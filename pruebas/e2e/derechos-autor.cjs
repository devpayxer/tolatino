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
  const [TN, ...T] = telefonosLibres('570556', 21), U = [], FIN = TN.slice(-4); // TN: el teléfono de quien avisa, solo de esta corrida (el fijo de antes salía en los avisos de otras pruebas)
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
  const base = (enlaces, o = {}) => ({ nombre: 'Rosa Marte Peña', direccion: `77 Calle Secreta ${RUN}, Hazleton PA`, telefono: `570 556 ${FIN}`, correo: `rosa${nc++}.${RUN}@ejemplo.com`, obra: `La foto del mural que tomé en 2024 ${RUN}`, enlaces: enlaces.map((x) => (typeof x === 'string' ? { url: x, detalle: '' } : x)), buenaFe: true, exacto: true, perjurio: true, firma: 'rosa marte pena', ...o });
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
  const secreto = new RegExp(`Calle Secreta|556.?${FIN}|rosa\\d*\\.${RUN}|Rosa Marte`, 'i');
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
  ok(av.length === 1 && avn.length === 1 && av[0].body.includes(a1.numero) && !new RegExp(`Rosa|mural|Secreta|556.?${FIN}|@`).test(JSON.stringify([av, avn])), 'a quien publicó le llega el aviso con su número, sin datos de nadie (el nombre y la obra los ve en su cuenta)');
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
  ok(mio.puede && mio.quien === 'Rosa Marte Peña' && /mural/.test(mio.obra) && mio.items.length === 1 && !new RegExp(`Secreta|556.?${FIN}|@`).test(JSON.stringify(mio)), 'quien lo publicó ve solo lo suyo, con el nombre y la obra');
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
  ok(antes === 0 && (await q1(`select derechos_reincidencia($1, null) n`, [AU])).n === 0, 'ni con la respuesta pendiente ni revertido cuenta para la reincidencia');
  ok(!(await caso(a1.numero, 'dmca_counter')) && /volvimos a mostrarlo/.test((await correos(a1.numero)).at(-1).abierto.subject), 'su caso se cierra y a quien avisó se le escribe');

  console.log('8 · Reincidencia');
  const ni = [], N8 = await negocio('repite'); let QR = null;
  for (let i = 0; i < 3; i++) { const f = await foto('business', N8, DU), a = await mandar(base([`${URL}/medios/n/${f}.jpg`])); await como(E1, async () => AC.decidirDmca(await caso(a.numero), 'aceptar', 'Completo')); ni.push(a.numero);
    QR = (await q1(`select id::text from queue_items where queue = 'dmca' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [N8]))?.id; if (i > 0) ok((await q1(`select derechos_reincidencia(null, $1) n`, [N8])).n === i + 1 && (i === 2) === !!QR, 'el caso sale justo al llegar al número'); }
  ok(!!QR && (await uno('businesses', N8)).status === 'active', 'con tres aceptados: se abre un caso y nada se cierra solo');
  ok(/solo un Admin/.test(msg(await como(equipo(S1, { role: 'moderador' }), () => AC.decidirReincide(QR, 'cerrar', 'x')))), 'cerrar es solo de un Admin');
  const kr = await CO.caso(E1, QR); ok(kr.dmca.t === 'reincide' && kr.dmca.n === 3 && kr.dmca.tope === 3, 'el caso dice cuántos y cuáles');
  const lev = await como(E1, () => AD.levantarDerechos(ni[1], 'mostrar', 'error', 'Nos equivocamos')), lev2 = await como(E1, () => AD.levantarDerechos(ni[2], 'mostrar', 'retirado', 'Lo retiró'));
  ok(lev.ok && lev2.ok && (await q1(`select derechos_reincidencia(null, $1) n`, [N8])).n === 1 && /Ya no llega/.test(msg(await como(E1, () => AC.decidirReincide(QR, 'cerrar', 'x')))), 'levantado (retirado o error) deja de contar, y ya no se puede cerrar por eso');
  for (let i = 0; i < 3; i++) { const p = await pub(`Repite ${i}`, AJ), a = await mandar(base([`${URL}/comunidad/p/${p}`])); await como(E1, async () => AC.decidirDmca(await caso(a.numero), 'aceptar', 'Completo')); }
  const QU = (await q1(`select id::text from queue_items where queue = 'dmca' and subject_kind = 'user' and subject_id = $1 and status = 'open'`, [AJ]))?.id;
  ok(!!QU && (await uno('users', AJ)).status === 'active' && (await como(E1, () => AC.decidirReincide(QU, 'cerrar', 'Tres avisos aceptados'))).ok && (await uno('users', AJ)).status === 'banned', 'una persona con tres: un Admin la cierra, con su motivo');

  const IF = (await q1(`insert into items (business_id, module, name, price_cents, sell, status) values ($1, 'menu', '{"es":"Con foto","en":"With photo"}', 900, true, 'live') returning id::text`, [N])).id, FI = await foto('item', IF, DU), uf = `/medios/n/${FI}.jpg`;
  await q(`update items set photos = array[$2] where id = $1`, [IF, uf]); const ai = await mandar(base([`${URL}${uf}`])), ri = await como(E1, async () => AC.decidirDmca(await caso(ai.numero), 'aceptar', 'Completo')), sin = (await uno('items', IF)).photos;
  const vi = await como(E1, () => AD.levantarDerechos(ai.numero, 'mostrar', 'retirado', 'Lo retiró')), con = (await uno('items', IF)).photos;
  ok(ri.ok && !(sin ?? []).includes(uf) && (await uno('items', IF)).status === 'live' && vi.ok && con.includes(uf), 'la foto de un plato: sale del plato, que sigue, y vuelve al levantar el aviso');
  console.log('8b · Los demás tipos, de punta a punta, y el panel');
  const M2 = await negocio('dos'), INM = await negocio('inm', 'NEG-INMUEBLE'), DEA = await negocio('dea', 'NEG-DEALER');
  const PC = await pub('Con comentario'), CC = (await q1(`insert into com_comments (post_id, author_user_id, city_id, body) values ($1, $2, 'hzl', 'Un comentario con el texto de otra persona') returning id::text`, [PC, AU])).id;
  const RE = (await q1(`insert into reviews (user_id, stars, business_id, city_id, src, body) values ($1, 5, $2, 'hzl', 'pk', 'Una reseña copiada entera de otra persona') returning id::text`, [AU, M2])).id;
  const VA = (await q1(`insert into job_postings (business_id, city_id, title, kind, pay_from_cents, days, start_min, end_min, status, published_at, created_by) values ($1, 'hzl', '{"es":"Cocinera","en":"Cook"}', 'ft', 1500, '{1,2}', 540, 1020, 'live', now(), $2) returning id::text`, [M2, DU])).id;
  const EV = await q1(`insert into events (business_id, city_id, title, slug, entry, format, start_date, start_min, end_min, status, approved_at, approved_by) select $1, 'hzl', '{"es":"Noche de prueba","en":"Test night"}', $2, 'free', format, current_date + 20, 1200, 1320, 'live', now(), $3::uuid from events limit 1 returning id::text, slug`, [M2, `noche-${RUN}`, S2]);
  const PR = (await q1(`insert into items (business_id, module, svc_kind, name, price_cents, sell, status) values ($1, 'svc', 'venta', '{"es":"Casa","en":"House"}', 15000000, true, 'live') returning id::text`, [INM])).id;
  await q(`insert into property_listings (item_id, business_id, city_id, kind, price_cents, status) values ($1, $2, 'hzl', 'venta_casa', 15000000, 'available')`, [PR, INM]);
  const CA = (await q1(`insert into items (business_id, module, svc_kind, name, price_cents, sell, status) values ($1, 'svc', 'auto', '{"es":"Carro","en":"Car"}', 900000, true, 'live') returning id::text`, [DEA])).id;
  await q(`insert into vehicle_listings (item_id, business_id, city_id, tax_bp, tax_cents, tags_cents, doc_fee_cents, otd_cents, year, price_cents, body, make, model, status) select $1, $2, 'hzl', 600, 54000, 0, 0, 954000, 2018, 900000, 'golf', 'Club Car', 'DS', 'lot'`, [CA, DEA]);
  const SV = (await q1(`insert into items (business_id, module, svc_kind, name, price_cents, sell, status, duration_min) values ($1, 'svc', 'fijo', '{"es":"Corte","en":"Cut"}', 2000, true, 'live', 30) returning id::text`, [M2])).id, NO2 = await novedad(M2, `Con comentario ${RUN}`);
  const NC = (await q1(`insert into post_comments (post_id, user_id, body) values ($1, $2, 'Comentario en la novedad, copiado') returning id::text`, [NO2, AU])).id;
  const HO = cargaApp('app/panel/acciones-menu.ts'), SE = cargaApp('app/panel/acciones-servicios.ts'), JO = cargaApp('lib/jobs.ts'), NOV = cargaApp('lib/novedades.ts'), EC = cargaApp('lib/evt-cambios.ts'), INL = cargaApp('lib/inmuebles.ts'), AUL = cargaApp('lib/autos.ts');
  const pan = (r) => { const m = r?.mensaje ?? r?.msg ?? r, g = r?.err ?? m; return !r.ok && /^Está oculto por un aviso de derechos de autor\. Contéstalo en Mi cuenta › Moderación\.$/.test(g.es) && /^It’s hidden by a copyright notice\. Answer it in My account › Moderation\.$/.test(g.en); };
  const duena = (f) => como(DU, f), Tn = {};
  const vio = { com_comments: (x) => x.status === 'visible', post_comments: (x) => x.status === 'visible', reviews: (x) => x.status === 'visible', job_postings: (x) => !x.hidden_at, events: (x) => !x.hidden_at, items: (x) => x.status === 'live' };
  const CASOS = [['comentario', 'com_comments', CC, `/comunidad/p/${PC}#c${CC}`], ['reseña', 'reviews', RE, `/n/${M2}`, `review:${RE}`], ['vacante', 'job_postings', VA, `/n/${M2}/empleo/${VA}`], ['evento', 'events', EV.id, `/eventos/${EV.slug}`], ['propiedad', 'items', PR, `/n/${INM}?producto=${PR}`],
    ['carro', 'items', CA, `/n/${DEA}?producto=${CA}`], ['servicio', 'items', SV, `/n/${M2}?producto=${SV}`], ['comentario de una novedad', 'post_comments', NC, `/n/${M2}`, `post_comment:${NC}`]];
  for (const [n, t, id, ruta, senal] of CASOS) {
    const a = await mandar(base([senal ? { url: `${URL}${ruta}`, detalle: `El texto de la ${n}` } : `${URL}${ruta}`])), qi = await caso(a.numero); Tn[n] = a.numero;
    if (senal) { const it = (await CO.caso(E1, qi)).dmca.S.find((x) => x.kind === 'page'), z = await como(E1, () => AC.senalarDmca(qi, it.id, senal, 'Es esta')); if (!z.ok) console.log('    señalar:', msg(z)); }
    const r = await como(E1, () => AC.decidirDmca(qi, 'aceptar', 'Completo')), oc = !vio[t](await uno(t, id));
    ok(a.ok && r.ok && oc && (await q1(`select count(*)::int n from businesses where id = any ($1) and status <> 'active'`, [[M2, INM, DEA]])).n === 0, `${n}: se oculta y la página sigue (${msg(a) || msg(r)})`);
  }
  ok(pan(await duena(() => JO.pasoVacante(M2, VA, 'publicar'))) && pan(await duena(() => D.tx((c) => INL.cambiarEstadoPropiedad(c, INM, PR, 'pending')))) && pan(await duena(() => D.tx((c) => AUL.cambiarEstadoCarro(c, DEA, CA, 'pending')))), 'el panel lo dice claro, en los dos idiomas: vacante, propiedad y carro');
  ok(pan(await duena(() => SE.servicioVisible(M2, SV, true))) && pan(await duena(() => HO.platoAgotar(N, IT, false, 'hoy'))) && pan(await duena(() => NOV.pasoNovedad(N, NV, 'otravez'))), 'y un servicio, un plato y una novedad');
  await q(`update events set status = 'paused' where id = $1`, [EV.id]); const ev = await EC.pausarVenta({ tipo: 'business', negocio: M2, userId: DU }, EV.id, false); await q(`update events set status = 'live' where id = $1`, [EV.id]);
  ok(pan(ev), `y reanudar un evento (${JSON.stringify(ev).slice(0, 120)})`);
  ok((await duena(() => HO.platoAgotar(N, IT, true, 'hoy'))).ok && (await duena(() => SE.servicioVisible(M2, SV, false))).ok && (await duena(() => HO.platoAgotar(N, IF, false, 'hoy'))).ok, 'apagarlo sí se puede, y lo que nada retiene se enciende igual');
  // 24 dic · Encender en lote, o guardar un plato encendido: nunca un «listo» falso.
  const SEC = (await q1(`insert into item_sections (business_id, module, name) values ($1, 'menu', '{"es":"Platos","en":"Dishes"}') returning id::text`, [N])).id; await q(`update items set section_id = $2::bigint where id = any ($1::bigint[])`, [[IT, IF], SEC]);
  const POR = [/Está oculto por un aviso de derechos de autor\. Contéstalo en Mi cuenta › Moderación\.$/, /It’s hidden by a copyright notice\. Answer it in My account › Moderation\.$/], dice = (g, n) => !!g && POR[0].test(g.es) && POR[1].test(g.en) && (n == null || (g.es.startsWith(`No se encendieron: ${n}.`) && g.en.startsWith(`Not turned on: ${n}.`)));
  await q(`update items set sold_out = true where id = any ($1::bigint[])`, [[IT, IF]]); const l6 = await duena(() => HO.platosLote(N, [IT, IF], 'on'));
  ok(l6.ok && l6.fuera === 1 && dice(l6.aviso, 1) && (await uno('items', IT)).sold_out && !(await uno('items', IF)).sold_out, `activar en lote con uno retenido: enciende el otro y dice cuántos no y por qué, en los dos idiomas (${JSON.stringify(l6).slice(0, 160)})`);
  await q(`update items set sell = false where id = any ($1::bigint[])`, [[IT, IF]]); const l7 = []; for (const v of ['pick', 'ambos']) l7.push(await duena(() => HO.platosLote(N, [IT, IF], 'ch', v)));
  ok(l7.every((r) => r.ok && r.fuera === 1 && dice(r.aviso, 1)) && !(await uno('items', IT)).sell && (await uno('items', IF)).sell, '«Se piden» en lote, igual');
  const l8 = await duena(() => HO.platosLote(N, [IT], 'on')), l9 = await duena(() => HO.platosLote(N, [IT], 'ch', 'ambos')); ok(!l8.ok && dice(l8.mensaje) && !l9.ok && dice(l9.mensaje), 'si todo lo elegido está retenido, no dice «listo»');
  const l10 = await duena(() => HO.platosLote(N, [IT, IF], 'ago')), l11 = await duena(() => HO.platosLote(N, [IT, IF], 'price', 'a100')), l12 = await duena(() => HO.platosLote(N, [IT, IF], 'ch', 'cat')); ok([l10, l11, l12].every((r) => r.ok && !r.fuera), 'apagar, el precio y «Solo catálogo» entran en todos');
  const SP = (await q1(`insert into items (business_id, module, name, price_cents, sell, status, template_id) select $1, 'menu', '{"es":"Sin precio","en":"No price"}', 0, false, 'live', id from service_templates where module = 'menu' limit 1 returning id::text`, [N])).id, l13 = await duena(() => HO.platosLote(N, [IT, IF, SP], 'ch', 'ambos'));
  ok(l13.ok && l13.fuera === 2 && /Ponle precio a 1 primero/.test(l13.aviso.es) && /No se encendieron: 1\./.test(l13.aviso.es) && /Set a price on 1 first/.test(l13.aviso.en) && /Not turned on: 1\./.test(l13.aviso.en), `uno sin precio y otro retenido: dice los dos (${l13.aviso?.es})`);
  const g1b = await duena(() => HO.platoGuardar(N, IT, { name: 'Plato cambiado', sell: true, ch: ['pick'], ago: false })), g2b = await duena(() => HO.platoGuardar(N, IF, { sell: true, ch: ['pick'], ago: false }));
  ok(g1b.ok && dice(g1b.aviso) && (await uno('items', IT)).name.es === 'Plato cambiado' && (await uno('items', IT)).status === 'hidden' && g2b.ok && !g2b.aviso, `guardar un plato encendido que está retenido: guarda lo escrito y dice que sigue oculto (${JSON.stringify(g1b).slice(0, 160)})`);
  const der = await LD.misDerechos(DU);
  ok([Tn.vacante, Tn.propiedad, Tn.carro, Tn.servicio].every((x) => der.some((y) => y.numero === x)) && !(await LD.misDerechos(AJ)).some((y) => Object.values(Tn).includes(y.numero)), 'Mi cuenta › Moderación los lista a quien puede contestar, y a nadie más');
  await q(`update items set sell = true where id = $1`, [SV]);
  for (const [n, t, id] of CASOS.filter((x) => x[0] !== 'comentario')) { const r = await como(E1, () => AD.levantarDerechos(Tn[n], 'mostrar', 'error', 'Nos equivocamos')); ok(r.ok && vio[t](await uno(t, id)), `${n}: vuelve a mostrarse al levantar el aviso (${msg(r)})`); }
  const kk = async (n) => { const z = await LD.contestar(AU, n, contra()); return z.ok ? caso(n, 'dmca_counter') : null; };
  const qn = await kk(Tn.comentario), rno = await como(E1, () => AC.decidirContra(qn, 'no', 'No es la persona que lo escribió.'));
  ok(rno.ok && (await avisos(AU, 'dmca_contra_no')).some((x) => /No es la persona/.test(x.body)) && !vio.com_comments(await uno('com_comments', CC)) && !(await LD.contestar(AU, Tn.comentario, contra())).ok, '«No procede» una respuesta: se le dice por qué, sigue oculto y no se manda otra');
  const PD = await pub('Con demanda'), ad = await mandar(base([`${URL}/comunidad/p/${PD}`])); await como(E1, async () => AC.decidirDmca(await caso(ad.numero), 'aceptar', 'Completo'));
  const qd = await kk(ad.numero); await dueno([[`update dmca_notices set email_confirmed_at = now() where number = $1`, [ad.numero]]]); const antesD = await como(E1, () => AC.decidirContra(qd, 'demanda', 'Llegó la demanda')); await como(E1, () => AC.decidirContra(qd, 'pasar', 'Trae todo')); const dem = await como(E1, () => AC.decidirContra(qd, 'demanda', 'Llegó la demanda por correo'));
  const kd = await q1(`select k.* from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1`, [ad.numero]);
  await dueno([[`update dmca_counters set from_on = current_date - 5, until_on = current_date - 1 where id = $1`, [kd.id]]]); await LD.barrerDerechos();
  ok(!antesD.ok && dem.ok && kd.status === 'lawsuit' && kd.lawsuit_by === S1 && (await uno('com_posts', PD)).status === 'hidden' && !(await como(E1, () => AC.decidirContra(qd, 'mostrar', 'ya'))).ok && (await avisos(AU, 'dmca_contra_demanda')).length === 1, '«Avisaron una demanda»: solo con el plazo corriendo; pasado el plazo sigue oculto y se le dice a quien lo publicó');
  const fin1 = await como(E1, () => AD.levantarDerechos(ad.numero, 'cerrar', 'retirado', 'La demanda terminó')); ok(fin1.ok && !!(await aviso1(ad.numero)).closed_at && (await uno('com_posts', PD)).status === 'hidden', 'terminada la demanda, el caso se cierra y sigue oculto');

  console.log('8c · Cerrar un negocio por reincidencia');
  const CE = await negocio('cierra');
  for (let i = 0; i < 3; i++) { const f = await foto('business', CE, DU), a = await mandar(base([`${URL}/medios/n/${f}.jpg`])); await como(E1, async () => AC.decidirDmca(await caso(a.numero), 'aceptar', 'Completo')); }
  const QC = (await q1(`select id::text from queue_items where queue = 'dmca' and subject_kind = 'business' and subject_id = $1 and status = 'open'`, [CE]))?.id;
  const OP = (await q1(`insert into operations (user_id, business_id, client_key, service_fee_cents, small_order_fee_cents, pay_mode, kind, city_id, number, status, stage, mode, total_cents, subtotal_cents) values ($1, $2, gen_random_uuid(), 0, 0, 'local', 'order', 'hzl', $3, 'confirmed', 'accepted', 'pickup', 1500, 1500) returning id::text`, [AU, CE, `DER-${RUN}`])).id;
  await q(`update businesses set status = 'hidden' where id = $1`, [CE]); const oc = await como(E1, () => AC.decidirReincide(QC, 'cerrar', 'Tres avisos'));
  ok(!oc.ok && /ya no está activo/.test(msg(oc)) && (await q1(`select status from queue_items where id = $1`, [QC])).status === 'open', 'si el negocio ya no está activo, lo dice y el caso sigue abierto');
  await q(`update businesses set status = 'active' where id = $1`, [CE]); const conOp = await como(E1, () => AC.decidirReincide(QC, 'cerrar', 'Tres avisos')), kce = await CO.caso(E1, QC);
  ok(!conOp.ok && /pedido/.test(msg(conOp)) && (await uno('businesses', CE)).status === 'active' && (await q1(`select status from queue_items where id = $1`, [QC])).status === 'open' && kce.dmca.curso?.some((x) => /pedido/.test(x.es)), `(4) con algo en curso no se cierra, y dice qué (${msg(conOp)})`);
  await q(`update operations set status = 'cancelled' where id = $1`, [OP]); const rc = await como(E1, () => AC.decidirReincide(QC, 'cerrar', 'Tres avisos aceptados')), bc = await uno('businesses', CE);
  ok(!!QC && rc.ok && bc.status === 'closed' && bc.status_reason === 'Tres avisos aceptados' && (await q1(`select status from queue_items where id = $1`, [QC])).status === 'decided', `un negocio con tres: un Admin lo cierra, con su motivo (${msg(rc)})`);
  const PA2 = cargaApp('lib/panel.ts');
  ok(!!(await duena(() => PA2.accesoPanel(CE))), 'y el dueño sigue entrando a su panel');
  ok((await uno('users', DU)).status === 'active', 'y la cuenta del dueño sigue');
  console.log('8d · La revisión de permisos y datos');
  // (1) y (8) Quien es parte, o solo puede ver, no recibe los datos de nadie.
  const PX = await pub('Es del equipo'), ax = await mandar(base([`${URL}/comunidad/p/${PX}`], { correo: `v.ictima+1.${RUN}@gmail.com` })), qx = await caso(ax.numero), limpioDe = (k) => !new RegExp(`Calle Secreta|556.?${FIN}|ejemplo\\.com|gmail\\.com|Rosa Marte`, 'i').test(JSON.stringify(k));
  const kp = await CO.caso(equipo(AU), qx);
  ok(!!kp && kp.suyoP && !kp.dmca && limpioDe(kp), '(1) quien lo publicó, siendo del equipo: ni la dirección, ni el teléfono, ni el correo, ni la firma');
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Otro', 'active', '{ord}')`, [M2, S2]);
  const FX = await foto('business', M2, DU), an = await mandar(base([`${URL}/medios/n/${FX}.jpg`])), qan = await caso(an.numero), kn = await CO.caso(equipo(S2), qan);
  ok(!!kn && kn.suyoN && !kn.dmca && limpioDe(kn), '(1) y quien es del negocio, tampoco');
  await q(`update users set email = $2 where id = $1`, [S2, `victima@gmail.com`]); await dueno([[`update dmca_notices set email_hash = $2 where number = $1`, [ax.numero, CI.huella('dmca:victima@gmail.com')]]]);
  const kv = await CO.caso(equipo(S2), qx); ok(!!kv && !kv.dmca && limpioDe(kv) && /tuyo/.test(msg(await como(equipo(S2), () => AC.decidirDmca(qx, 'no', 'x mal')))), '(1) ni quien lo mandó');
  const kver = await CO.caso(equipo(S1, { puede: (a, b) => b === 'ver' }), qx); ok(!!kver.dmca && !kver.dmca.datos && limpioDe(kver), '(8) con solo ver, el caso sin los datos');
  // (3) Levantar o cerrar: la misma comprobación, también sin nada oculto.
  await como(E1, () => AC.decidirDmca(qx, 'aceptar', 'Completo'));
  ok(/tuyo/.test(msg(await como(equipo(S2), () => AD.levantarDerechos(ax.numero, 'cerrar', 'error', 'lo mandé yo')))), '(3) quien mandó el aviso no lo cierra ni lo levanta');
  const lista = async (st) => (await LD.avisosAceptados(st, ax.numero, null)).filas.length; ok(await lista(E1) === 1 && await lista(equipo(S2)) === 0 && await lista(equipo(AU)) === 0, '(1) y la lista de aceptados no se lo enseña a quien es parte');
  await dueno([[`update dmca_items set status = 'kept', held = false where notice_id = (select id from dmca_notices where number = $1)`, [ax.numero]]]);
  ok(/tuyo/.test(msg(await como(equipo(AU), () => AD.levantarDerechos(ax.numero, 'cerrar', 'error', 'cerrar lo mío')))), '(3) ni lo cierra quien lo publicó, aunque ya no quede nada oculto');
  // (5) Lo señalado de otra ciudad.
  const otra = (await q1(`select id from cities where id <> 'hzl' order by id limit 1`)).id, SH = equipo(S1, { cities: ['hzl'] });
  const ay = await mandar(base([{ url: `${URL}/n/${M2}`, detalle: 'La foto de la entrada' }])), qy = await caso(ay.numero), ny = await aviso1(ay.numero), iy = await q1(`select id::text from dmca_items where notice_id = $1`, [ny.id]);
  await dueno([[`insert into dmca_items (notice_id, city_id, kind, target_id, path, owner_side, user_id) values ($1, $2, 'com_post', $3, '/x', 'persona', $4)`, [ny.id, otra, PC, AU]]]);
  const kc5 = await CO.caso(SH, qy); ok(!kc5?.dmca && limpioDe(kc5 ?? {}) && !!(await CO.caso(E1, qy)).dmca, '(5) con algo de otra ciudad, el caso no enseña los datos');
  ok(/otra ciudad/.test(msg(await como(SH, () => AC.senalarDmca(qy, iy.id, `media:${FX}`, 'Es esta')))), '(5) ni se señala');
  const PZ = await pub('Dos ciudades'), az = await mandar(base([`${URL}/comunidad/p/${PZ}`])); await como(E1, async () => AC.decidirDmca(await caso(az.numero), 'aceptar', 'Completo')); const qz = await kk(az.numero);
  const czE = async () => q1(`select k.* from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1 order by k.id desc limit 1`, [az.numero]);
  await dueno([[`insert into dmca_items (notice_id, city_id, kind, target_id, path, owner_side, user_id, status) values ((select id from dmca_notices where number = $1), $2, 'com_post', $3, '/x', 'persona', $4, 'kept')`, [az.numero, otra, PC, AU]]]);
  ok(/otra ciudad/.test(msg(await como(SH, () => AC.decidirContra(qz, 'falta', 'Falta algo')))), '(5) ni se decide la respuesta');
  if ((await czE()).status !== 'received') await dueno([[`update dmca_counters set status = 'received' where id = $1`, [(await czE()).id]], [`update queue_items set status = 'open' where id = $1`, [qz]]]);
  // (2) El nombre y la dirección de quien contesta no van a un correo que nadie confirmó.
  const nCor = async () => (await correos(az.numero)).length, an1 = await nCor(), sinC = await como(E1, () => AC.decidirContra(qz, 'pasar', 'Trae todo'));
  ok(!sinC.ok && /sin confirmar/.test(msg(sinC)) && /carta/.test(msg(sinC)) && await nCor() === an1 && (await czE()).status === 'received', '(2) con el correo sin confirmar no se pasa por correo: lo dice');
  const porC = await como(E1, () => AC.decidirContra(qz, 'carta', 'Mandada por carta certificada')); ok(porC.ok && await nCor() === an1 && !!(await czE()).from_on && +(await q1(`select count(*) n from audit_entries where action = 'derechos.contra.carta' and actor_id = $1`, [S1])).n === 1, '(2) mandada por carta: se anota, corre el plazo y no sale ningún correo');
  // (7) Un comentario hecho como negocio es del negocio.
  const CN = (await q1(`insert into com_comments (post_id, author_user_id, city_id, body, business_id) values ($1, $2, 'hzl', 'Un comentario del negocio con texto ajeno', $3) returning id::text`, [PC, AJ, M2])).id;
  const a7 = await mandar(base([`${URL}/comunidad/p/${PC}#c${CN}`])), i7 = await q1(`select i.* from dmca_items i join dmca_notices n on n.id = i.notice_id where n.number = $1`, [a7.numero]), q7 = await caso(a7.numero);
  await q(`update users set email = null where id = $1`, [S2]);
  ok(i7.owner_side === 'negocio' && i7.business_id === M2 && /negocio tuyo/.test(msg(await como(equipo(S2), () => AC.decidirDmca(q7, 'falta', 'Falta algo')))), '(7) un comentario hecho como negocio es del negocio: alguien de su equipo no lo decide');
  const r0 = (await q1(`select derechos_reincidencia(null, $1) n`, [M2])).n; await como(E1, () => AC.decidirDmca(q7, 'aceptar', 'Completo')); ok((await q1(`select derechos_reincidencia(null, $1) n`, [M2])).n === r0 + 1, '(7) y cuenta para la reincidencia del negocio');
  // (4) Los topes.
  await dueno([[`delete from rate_counters where scope like 'dmca_%'`, []]]); const mas = []; for (const x of [`Vic.Tima${RUN}@gmail.com`, `victima${RUN}+1@gmail.com`, `victima${RUN}+2@googlemail.com`, `v.i.ctima${RUN}+3@gmail.com`]) mas.push(await mandar(base([`${URL}/comunidad/p/${P2}`], { correo: x })));
  ok(mas.map((r) => r.ok).join() === 'true,true,true,false', '(4) el mismo buzón con + o con puntos cuenta como uno');
  const hoyN = +(await q1(`select count(*) n from dmca_notices where created_at > now() - interval '1 day' and source = 'formulario'`)).n;
  await dueno([[`insert into dmca_notices (city_id, source, lang, work) select 'hzl', 'formulario', 'es', 'Relleno ' || $2::text from generate_series(1, $1::int)`, [Math.max(0, 200 - hoyN), RUN]]]);
  const g1 = await mandar(base([`${URL}/comunidad/p/${P2}`])), g2 = await mandar(base([`${URL}/comunidad/p/${P2}`]));
  ok(g1.ok && g2.ok && !!(await caso(g1.numero)) && !!(await caso(g2.numero)) && (await correos(g1.numero)).length === 0 && g1.sinAcuse === true, '(4) pasado el tope global el aviso entra a la cola igual; solo no sale el acuse');
  ok((await avisos(S1, 'dmca_plazo')).filter((x) => /sin acuse/.test(x.body)).length === 1, '(4) y el equipo recibe una alerta, una sola vez');
  // (6) Un correo privado que falla no deja la dirección en claro.
  process.env.TOLATINO_CORREO_MODO = 'ses'; const COR = cargarApp('apps/web/lib/correo/index.ts', { ...STUBS, 'apps/web/lib/correo/ses.ts': { enviarSES: async () => ({ ok: false, error: '400 Email address is not verified: privada@ejemplo.com' }), sesListo: () => true } });
  const e6 = await COR.encolar({ userId: null, to: `privada.${RUN}@ejemplo.com`, tpl: 'dmca', subject: 'x', html: 'x', text: 'x', ref: ['dmca_notice', String(ny.id)], idem: `der6:${RUN}`, privado: true });
  for (let i = 0; i < 20 && (await uno('email_outbox', e6.id)).status === 'pendiente'; i++) await new Promise((z) => setTimeout(z, 100)); delete process.env.TOLATINO_CORREO_MODO; const f6 = await uno('email_outbox', e6.id);
  ok(f6.error === '400' && !/ejemplo/.test(JSON.stringify(f6)), `(6) de un correo privado que falla se guarda solo el código (${f6.status}: ${f6.error})`);

  console.log('8e · Estados y carreras');
  const acepta = async (n) => como(E1, async () => AC.decidirDmca(await caso(n), 'aceptar', 'Completo')), levanta = (n) => como(E1, () => AD.levantarDerechos(n, 'mostrar', 'retirado', 'Lo retiró')), man = async (u, o) => (await mandar(base([`${URL}${u}`], o))).numero;
  // (1a) Dos avisos sobre lo mismo.
  const D1 = await pub('Dos avisos'), n1a = await man(`/comunidad/p/${D1}`), n1b = await man(`/comunidad/p/${D1}`); await acepta(n1a); await acepta(n1b);
  await levanta(n1a); const e1 = (await uno('com_posts', D1)).status, a1s = (await avisos(AU, 'dmca_sigue')).length, v1s = (await avisos(AU, 'dmca_visible')).length; await levanta(n1b);
  ok(e1 === 'hidden' && (await uno('com_posts', D1)).status === 'visible' && a1s === 1 && (await avisos(AU, 'dmca_visible')).length === v1s + 1, '(1a) dos avisos sobre lo mismo: vuelve al levantar los dos; con uno solo sigue oculto, y así se dice');
  // (1b) Otra causa mientras está retenido: publicación, comentario, plato, novedad, comentario de novedad, vacante, evento, reseña, propiedad, carro y foto.
  const NB = await novedad(M2, `Otra causa ${RUN}`), KB = (await q1(`insert into post_comments (post_id, user_id, body) values ($1, $2, 'Otro comentario en la novedad') returning id::text`, [NB, AU])).id, FB = await foto('business', M2, DU), PB = await pub('Otra causa'), EVR = cargaApp('lib/evt-revision.ts');
  const CB = (await q1(`insert into com_comments (post_id, author_user_id, city_id, body) values ($1, $2, 'hzl', 'Otro comentario con texto de alguien') returning id::text`, [PC, AU])).id;
  const OTRA = [['publicación', 'com_posts', PB, `/comunidad/p/${PB}`, null, (o) => CM.pubOcultar(PB, o, 'Otra causa')], ['comentario', 'com_comments', CB, `/comunidad/p/${PC}#c${CB}`, null, (o) => CM.cmComOcultar(CB, o, 'Otra causa')],
    ['servicio', 'items', SV, `/n/${M2}?producto=${SV}`, null, (o) => AN.platoOcultar(M2, SV, o, 'Otra causa', 'otra')], ['propiedad', 'items', PR, `/n/${INM}?producto=${PR}`, null, (o) => AN.propiedadOcultar(INM, PR, o, 'Otra causa', false, 'otra')], ['carro', 'items', CA, `/n/${DEA}?producto=${CA}`, null, (o) => AN.carroOcultar(DEA, CA, o, 'Otra causa', false, 'otra')],
    ['vacante', 'job_postings', VA, `/n/${M2}/empleo/${VA}`, null, (o) => AN.vacanteOcultar(M2, VA, o, 'Otra causa', 'otra')], ['evento', 'events', EV.id, `/eventos/${EV.slug}`, null, async (o) => { const e = await EVR.ocultarEvento(E1, EV.id, o, 'Otra causa', 'otra'); return { ok: !e.err, mensaje: e.err }; }],
    ['novedad', 'business_posts', NB, `/n/${M2}`, `post:${NB}`, (o) => AN.novedadOcultar(M2, NB, o, 'Otra causa')], ['reseña', 'reviews', RE, `/n/${M2}`, `review:${RE}`, (o) => AN.resenaOcultar(M2, RE, o, 'Otra causa')], ['foto', 'media', FB, `/medios/n/${FB}.jpg`, null, (o) => AN.foto(M2, FB, o, 'Otra causa')],
    ['comentario de novedad', 'post_comments', KB, `/n/${M2}`, `post_comment:${KB}`, (o) => AN.comentarioOcultar(M2, KB, o, 'Otra causa')]];
  const ve = { ...vio, com_posts: (x) => x.status === 'visible', business_posts: (x) => !x.hidden_at, media: (x) => x.status === 'visible' };
  const conAviso = async (ruta, senal) => { const a = await mandar(base([senal ? { url: `${URL}${ruta}`, detalle: 'Lo que se ve en la página' } : `${URL}${ruta}`])), qi = await caso(a.numero); if (!a.ok) console.log('   ', ruta, msg(a)); if (senal) { const it = (await CO.caso(E1, qi)).dmca.S.find((x) => x.kind === 'page'); await como(E1, () => AC.senalarDmca(qi, it.id, senal, 'Es esta')); } return a.numero; };
  for (const [n, t, id, ruta, senal, oc] of OTRA) {
    const x1 = await conAviso(ruta, senal); await acepta(x1); const h = await como(E1, () => oc(true)); const l = await levanta(x1), tras = ve[t](await uno(t, id)); const vu = await como(E1, () => oc(false));
    ok(h.ok && l.ok && !tras && vu.ok && ve[t](await uno(t, id)), `(1b) ${n}: ocultada también por otra causa, al levantar el aviso sigue oculta, y el equipo la restaura (${msg(h)})`);
  }
  for (const [n, t, id, ruta, senal, oc] of OTRA) {
    const x1 = await conAviso(ruta, senal); await como(E1, () => oc(true)); await acepta(x1); await levanta(x1); const queda = !ve[t](await uno(t, id)); await como(E1, () => oc(false));
    const x2 = await conAviso(ruta, senal); await como(E1, () => oc(true)); await acepta(x2); const rr = await como(E1, () => oc(false)), sigue = !ve[t](await uno(t, id)); await levanta(x2);
    ok(queda && !rr.ok && sigue && ve[t](await uno(t, id)), `(1c) ${n}: ya oculta por otra causa, sigue; y si esa causa se resuelve mientras tanto, vuelve al levantar el aviso`);
  }
  const FR = await foto('com_post', PB, AU), xr = await man(`/medios/n/${FR}.jpg`); await q(`update media set status = 'review' where id = $1`, [FR]); await acepta(xr); await cargaApp('lib/derechos-retencion.ts').noVuelve(db, 'media', FR, (a) => a); await levanta(xr);
  ok((await uno('media', FR)).status === 'visible', '(1c) una foto en revisión que se aprueba mientras el aviso la retiene vuelve al levantarlo');
  // (3) La reincidencia cuenta cosas, no avisos, y no lo que tiene una respuesta pendiente.
  const RZ = await persona('Repite'), PQ = await pub('La misma', RZ), mism = []; for (let i = 0; i < 3; i++) mism.push(await man(`/comunidad/p/${PQ}`)); for (const x of mism) await acepta(x);
  const cu = async () => (await q1(`select derechos_reincidencia($1, null) n`, [RZ])).n, c3 = await cu(); await LD.contestar(RZ, mism[0], contra()); await LD.contestar(RZ, mism[1], contra()); await LD.contestar(RZ, mism[2], contra());
  ok(c3 === 1 && await cu() === 0, `(3) tres avisos sobre lo mismo cuentan uno (${c3}), y con una respuesta pendiente, ninguno`);
  // (5) Una respuesta que nadie pasa.
  const k5 = await q1(`select k.* from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1`, [mism[0]]); await dueno([[`update dmca_counters set created_at = now() - interval '9 days' where id = $1`, [k5.id]], [`update queue_items set priority = 'normal' where queue = 'dmca' and subject_kind = 'dmca_counter' and subject_id = $1`, [String(k5.id)]]]);
  await LD.barrerDerechos(); await LD.barrerDerechos();
  ok((await avisos(S1, 'dmca_plazo')).filter((x) => x.body.includes(mism[0]) && /sin pasar/.test(x.body)).length === 1 && (await q1(`select priority from queue_items where queue = 'dmca' and subject_kind = 'dmca_counter' and subject_id = $1`, [String(k5.id)])).priority === 'alta', '(5) una respuesta que nadie pasa en 3 días hábiles: una alerta y prioridad alta');
  await LD.confirmarAviso('x'.repeat(30)); await dueno([[`update dmca_notices set email_confirmed_at = now() where number = any ($1)`, [mism]]]);
  const q5 = await caso(mism[0], 'dmca_counter'); await como(E1, () => AC.decidirContra(q5, 'pasar', 'Trae todo')); const k5b = await q1(`select until_on::text h, derechos_mas_habiles((now() at time zone 'America/New_York')::date, 14)::text d from dmca_counters where id = $1`, [k5.id]);
  ok(k5b.h === k5b.d, '(5) el plazo corre desde que se pasa, no desde que llegó');
  // (6) Todos a la vez, sin bloquearse.
  const q6 = await caso(mism[1], 'dmca_counter'), k6 = (await q1(`select k.id::text from dmca_counters k join dmca_notices n on n.id = k.notice_id where n.number = $1`, [mism[1]])).id; let trab = 0;
  for (let i = 0; i < 6; i++) await Promise.all([como(E1, () => AC.decidirContra(q6, 'demanda', 'Demanda')), LD.volverPorContra(k6, S1), como(E1, () => AC.decidirContra(q6, 'mostrar', 'Ya')), como(equipo(S1, { cities: [otra] }), () => AD.levantarDerechos(mism[1], 'mostrar', 'error', 'Nada'))].map((p) => p.catch((e) => { trab++; console.log('   ', e.message); })));
  ok(trab === 0, '(6) decidir, volver a mostrar y levantar a la vez: nadie se traba');
  // (7) Una aceptación a medias.
  const PM = await pub('A medias'), nm7 = await man(`/comunidad/p/${PM}`); await dueno([[`update dmca_items set held = true where notice_id = (select id from dmca_notices where number = $1)`, [nm7]], [`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_at = now(), hidden_reason = $2 where id = $1`, [PM, `Aviso de derechos de autor ${nm7}`]]]);
  const qm7 = await caso(nm7), rm7 = await como(E1, () => AC.decidirDmca(qm7, 'no', 'No usa la obra'));
  ok(rm7.ok && (await uno('com_posts', PM)).status === 'visible', `(7) a medias y no procede: lo que se alcanzó a ocultar vuelve (${msg(rm7)})`);
  const PM2 = await pub('A medias dos'), nm8 = await man(`/comunidad/p/${PM2}`); await dueno([[`update dmca_items set held = true where notice_id = (select id from dmca_notices where number = $1)`, [nm8]], [`update com_posts set status = 'hidden', hidden_by = 'admin', hidden_at = now(), hidden_reason = $2 where id = $1`, [PM2, `Aviso de derechos de autor ${nm8}`]]]);
  ok((await acepta(nm8)).ok && (await levanta(nm8)).ok && (await uno('com_posts', PM2)).status === 'visible', '(7) a medias y se acepta otra vez: termina');
  // (8) El cierre por silencio.
  const q8 = await caso(mism[2], 'dmca_counter'); await como(E1, () => AC.decidirContra(q8, 'falta', 'Falta la dirección')); await dueno([[`update dmca_notices set decided_at = now() - interval '40 days' where number = $1`, [mism[2]]]]); await LD.barrerDerechos(); const ab8 = !(await aviso1(mism[2])).closed_at;
  await dueno([[`update dmca_counters set decided_at = now() - interval '31 days' where notice_id = (select id from dmca_notices where number = $1)`, [mism[2]]]]); await LD.barrerDerechos();
  ok(ab8 && !!(await aviso1(mism[2])).closed_at, '(8) el cierre por silencio cuenta desde que se pidió lo que falta');
  // (9) La fusión de negocios.
  const Q9 = await negocio('queda'), U9 = await negocio('dup'), F9 = await foto('business', U9, DU), n9 = await man(`/medios/n/${F9}.jpg`); await acepta(n9);
  const f9 = await D.tx((c) => cargaApp('lib/negocio-cambios.ts').aplicarFusion(c, { queda: Q9, dup: U9, aprobo: S1, motivo: 'Es el mismo' }));
  ok(f9.ok && (await q1(`select i.business_id b from dmca_items i join dmca_notices n on n.id = i.notice_id where n.number = $1`, [n9])).b === Q9 && (await q1(`select derechos_reincidencia(null, $1) n`, [Q9])).n === 1 && !!(await LD.miAviso(DU, n9)), `(9) al juntar dos negocios, sus avisos pasan al que queda (${f9.msg ?? ''})`);
  // (10) Pasar por correo: no dejó, no salió, y mandarlo otra vez.
  const PT = await pub('Por carta'); await como(E1, () => AD.altaDerechos(base([`${URL}/comunidad/p/${PT}`], { correo: '' }), 'carta', false)); const nt = (await q1(`select number n from dmca_notices order by id desc limit 1`)).n; await acepta(nt); const qt = await kk(nt), rt = await como(E1, () => AC.decidirContra(qt, 'pasar', 'Trae todo'));
  ok(!rt.ok && /no dejó correo/.test(msg(rt)), `(10) sin correo, lo dice (${msg(rt)})`);
  const c10 = (await correos(mism[0])).length, re10 = await como(E1, () => AC.decidirContra(q5, 'reenviar', 'No le llegó')); ok(re10.ok && (await correos(mism[0])).length === c10 + 1 && (await q1(`select until_on::text h from dmca_counters where id = $1`, [k5.id])).h === k5b.h, '(10) se manda otra vez, sin mover el plazo');

  console.log('8f · Estafa, a la vez y cuentas que se juntan');
  // (1) La pausa por posible estafa y el aviso, sobre lo mismo: cada uno levanta solo lo suyo.
  const EE = equipo(S1, { colas: ['dmca', 'apel', 'rep', 'estafa'] }); let nh = 0;
  const conEstafa = async () => { const it = (await q1(`insert into items (business_id, module, svc_kind, name, price_cents, sell, status) values ($1, 'svc', 'venta', '{"es":"Casa dos","en":"House two"}', 15000000, true, 'live') returning id::text`, [INM])).id; await q(`insert into property_listings (item_id, business_id, city_id, kind, price_cents, status) values ($1, $2, 'hzl', 'venta_casa', 15000000, 'available')`, [it, INM]);
    const op = (await q1(`insert into operations (user_id, business_id, client_key, service_fee_cents, small_order_fee_cents, pay_mode, kind, city_id, number, status, stage, mode, total_cents, subtotal_cents, details) values ($1, $2, gen_random_uuid(), 0, 0, 'local', 'visit', 'hzl', $3, 'confirmed', 'accepted', 'pickup', 0, 0, jsonb_build_object('item_id', $4::text)) returning id::text`, [AU, INM, `DEV-${RUN}-${nh}`, it])).id;
    const h = (await q1(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, status, escalated_at, escalated_by) values ($1, $2, $3, 'hzl', $4, 'ver', 'escalated', now(), 'system') returning id::text`, [`AY-${RUN}-${nh++}`, op, INM, AU])).id;
    const qi = (await q1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id, priority) values ('estafa', 'help_request', $1, $2, 'hzl', 'alta') returning id::text`, [h, INM])).id;
    return { it, qi, h, u: `/n/${INM}?producto=${it}`, pausa: (o) => como(EE, () => AC.pausaEstafa(qi, o, 'Posible estafa en revisión')), ve: async () => { const x = await uno('items', it); return x.status === 'live' ? 'se ve' : /^Pausa por revisión/.test(x.hidden_reason) ? 'estafa' : /^Aviso de derechos/.test(x.hidden_reason) ? 'aviso' : x.hidden_reason; } }; };
  { const x = await conEstafa(), n = await man(x.u); await acepta(n); const p = await x.pausa(true), v1 = await x.ve(); await levanta(n); const v2 = await x.ve(), r = await x.pausa(false), v3 = await x.ve();
    ok(p.ok && v1 === 'estafa' && v2 === 'estafa' && r.ok && v3 === 'se ve', `(1) oculto por un aviso y pausado por estafa: al levantar el aviso sigue en pausa, y al reanudar se ve (${msg(p)} ${v1} · ${v2} · ${msg(r)} ${v3})`); }
  { const x = await conEstafa(), n = await man(x.u); await acepta(n); await x.pausa(true); const r = await x.pausa(false), v1 = await x.ve(), h = await uno('help_requests', x.h); await levanta(n);
    ok(v1 === 'aviso' && !!h.unpaused_at && await x.ve() === 'se ve', '(1) al revés: se levanta la estafa, sigue el aviso, y al levantarlo se ve');
    ok(msg(r).includes(n) && +(await q1(`select count(*) n from audit_entries where action = 'estafa.reanudar' and target_id = $1`, [x.qi])).n === 1, `(1) y a quien reanuda se le dice que la pausa se quitó y qué lo sigue ocultando, con su renglón en la auditoría (${msg(r)})`); }
  { const x = await conEstafa(), n = await man(x.u); await x.pausa(true); await acepta(n); const v1 = await x.ve(); await levanta(n); const v2 = await x.ve(); const y = await conEstafa(), m = await man(y.u); await y.pausa(true); await acepta(m); const s = await como(EE, () => AC.decidirEstafa(y.qi, 'sin_accion', 'No encontramos una estafa')), v3 = await y.ve(); await levanta(m); const v4 = await y.ve();
    ok(v1 === 'estafa' && v2 === 'estafa' && s.ok && v3 === 'aviso' && v4 === 'se ve', `(1) pausado antes del aviso: lo mismo, en los dos órdenes (${[v1, v2, v3, v4].join(' · ')} ${msg(s)})`); }
  { const x = await conEstafa(), n = await man(x.u); await acepta(n); await x.pausa(true); const s = await como(EE, () => AC.decidirEstafa(x.qi, 'sancion', 'Sí era una estafa')); await levanta(n); ok(s.ok && (await uno('items', x.it)).status === 'hidden', '(1) y si la estafa termina en sanción, levantar el aviso no lo muestra'); }

  // (2) Dos decisiones a la vez, con dos conexiones.
  const AX = await persona('Equis'), AYY = await persona('Ygriega'), duerme = (ms) => new Promise((z) => setTimeout(z, ms)), YA = /ya se decidió|ya pasó de ese paso/, malas = [];
  const seguro = (p) => p.catch((e) => { malas.push(`${e.code ?? ''} ${e.message}`); return { ok: false, mensaje: `EXPLOTÓ ${e.message}` }; });
  const dosCosas = async () => { const p = await pub('A la vez', AX), c = (await q1(`insert into com_comments (post_id, author_user_id, city_id, body) values ($1, $2, 'hzl', 'Un comentario a la vez') returning id::text`, [PC, AYY])).id, f = await foto('business', INM, DU); return { p, c, f, urls: [`${URL}/comunidad/p/${p}`, `${URL}/comunidad/p/${PC}#c${c}`, `${URL}/medios/n/${f}.jpg`], ven: async () => [(await uno('com_posts', p)).status, (await uno('com_comments', c)).status, (await uno('media', f)).status].map((x) => x === 'visible') }; };
  const raro = [], gana = { aceptar: 0, no: 0 };
  for (let i = 0; i < 16; i++) { const x = await dosCosas(), a = await mandar(base(x.urls)), qi = await caso(a.numero), otra2 = i % 2 ? 'falta' : 'no', D1b = [0, 0, 10, 20, 30, 45, 60, 80][i >> 1];
    const [ra, rb] = await Promise.all([seguro(como(E1, () => AC.decidirDmca(qi, 'aceptar', 'Completo'))), duerme(D1b).then(() => seguro(como(equipo(S2), () => AC.decidirDmca(qi, otra2, 'No procede este'))))]);
    const n = await aviso1(a.numero), V = await x.ven(), I = (await q(`select status, held from dmca_items where notice_id = $1`, [n.id])).rows, pierde = ra.ok ? rb : ra; gana[ra.ok ? 'aceptar' : 'no']++;
    const bienA = n.status === 'accepted' && V.every((v) => !v) && I.every((y) => y.held && y.status === 'hidden'), bienN = ['rejected', 'incomplete'].includes(n.status) && V.every((v) => v) && I.every((y) => !y.held && y.status === 'kept');
    if (ra.ok === rb.ok || !YA.test(msg(pierde)) || !(ra.ok ? bienA : bienN)) raro.push(`${i}: ${msg(ra)} / ${msg(rb)} → ${n.status} ${V} ${JSON.stringify(I)}`); }
  ok(!raro.length && gana.aceptar > 0 && gana.no > 0, `(2) aceptar y rechazar a la vez, 16 veces: gana uno, el otro se entera y queda todo oculto o todo a la vista (ganó aceptar ${gana.aceptar}, rechazar ${gana.no}) ${raro.slice(0, 3).join(' | ')}`);
  ok((await avisos(AX, 'com_hide')).length + (await avisos(AYY, 'com_hide')).length + (await avisos(AYY, 'com_hide_com')).length === 0, '(2) y a nadie le llega «ocultamos lo tuyo, puedes apelar» de algo que no se ocultó');
  // Lo mismo, clavado en el peor momento: la marca ya puesta y sin ocultar todavía (la publicación la agarra otra conexión), entra el «no procede» y después sigue la aceptación.
  { const x = await dosCosas(), a = await mandar(base(x.urls)), qi = await caso(a.numero), c = await db.connect(); await c.query('begin'); await c.query(`select 1 from com_posts where id = $1 for update`, [x.p]);
    const pa = seguro(como(E1, () => AC.decidirDmca(qi, 'aceptar', 'Completo'))); await duerme(400); const rb = await seguro(como(equipo(S2), () => AC.decidirDmca(qi, 'no', 'No procede este'))); await c.query('commit'); c.release(); const ra = await pa;
    const I = (await q(`select status, held from dmca_items where notice_id = $1`, [(await aviso1(a.numero)).id])).rows, av2 = (await q(`select tpl from notifications where user_id = any ($1::uuid[]) and tpl ~ 'hide'`, [[AX, AYY]])).rows;
    ok(rb.ok && !ra.ok && YA.test(msg(ra)) && (await x.ven()).every((v) => v) && I.every((y) => !y.held && y.status === 'kept') && !av2.length, `(2) el «no procede» entra a mitad de la aceptación: todo a la vista, sin marca y sin un aviso falso a su autor (${msg(ra)} ${await x.ven()} ${JSON.stringify(av2)})`); }
  await q(`update users set email = null where id = $1`, [S2]); const rar2 = [], quien2 = {};
  for (const [A1, B1] of [['carta', 'falta'], ['falta', 'carta'], ['no', 'carta'], ['carta', 'no'], ['falta', 'no'], ['no', 'falta'], ['mostrar', 'demanda'], ['demanda', 'mostrar'], ['mostrar', 'mostrar'], ['carta', 'carta']]) {
    const p = await pub('Dos decisiones', AX), n = await man(`/comunidad/p/${p}`); await acepta(n); await LD.contestar(AX, n, contra()); const qi = await caso(n, 'dmca_counter'), k = async () => q1(`select k.* from dmca_counters k join dmca_notices x on x.id = k.notice_id where x.number = $1`, [n]);
    if (/mostrar|demanda/.test(A1 + B1)) { await como(E1, () => AC.decidirContra(qi, 'carta', 'Por carta')); await dueno([[`update dmca_counters set from_on = current_date - 3, until_on = current_date + 5 where id = $1`, [(await k()).id]]]); }
    const [ra, rb] = await Promise.all([seguro(como(E1, () => AC.decidirContra(qi, A1, 'Primera decisión'))), seguro(como(equipo(S2), () => AC.decidirContra(qi, B1, 'Segunda decisión')))]), g = ra.ok ? A1 : B1, y = await k(), ve2 = (await uno('com_posts', p)).status === 'visible'; quien2[g] = (quien2[g] ?? 0) + 1;
    const est = { carta: 'sent', falta: 'incomplete', no: 'rejected', mostrar: 'restored', demanda: 'lawsuit' }[g], pierde = ra.ok ? rb : ra;
    if (ra.ok === rb.ok || y.status !== est || ve2 !== (g === 'mostrar') || !(YA.test(msg(pierde)) || (/mostrar/.test(A1 + B1) && /Todavía no se puede|ya se decidió/.test(msg(pierde))))) rar2.push(`${A1}/${B1}: ${msg(ra)} / ${msg(rb)} → ${y.status} ${ve2}`); }
  ok(!rar2.length, `(2) dos decisiones a la vez sobre la misma respuesta: vale una y la otra se entera (${JSON.stringify(quien2)}) ${rar2.slice(0, 3).join(' | ')}`);

  // (3) La respuesta que llega mientras corre el cierre por silencio: con el aviso agarrado por otra conexión, para que las dos esperen y entren en cada orden.
  const conAgarre = async (n, F) => { const c = await db.connect(); try { await c.query('begin'); await c.query(`select 1 from dmca_notices where number = $1 for update`, [n]); const P = []; for (const f of F) { P.push(f()); await duerme(250); } await c.query('commit'); return await Promise.all(P); } catch (e) { await c.query('rollback').catch(() => 0); throw e; } finally { c.release(); } };
  const vencido = async () => { const p = await pub('En silencio', AX), n = await man(`/comunidad/p/${p}`); await acepta(n); await dueno([[`update dmca_notices set decided_at = now() - interval '40 days' where number = $1`, [n]]]); return n; };
  const estado = async (n) => ({ cerrado: !!(await aviso1(n)).closed_at, casos: +(await q1(`select count(*) n from queue_items q join dmca_counters k on k.id::text = q.subject_id join dmca_notices x on x.id = k.notice_id where q.queue = 'dmca' and q.subject_kind = 'dmca_counter' and q.status = 'open' and x.number = $1`, [n])).n });
  const nA = await vencido(), [cA] = await conAgarre(nA, [() => seguro(LD.contestar(AX, nA, contra())), () => seguro(LD.barrerDerechos())]), eA = await estado(nA);
  ok(cA.ok && !eA.cerrado && eA.casos === 1, `(3) la respuesta entra justo antes del cierre: el caso no se cierra y queda en la cola (${msg(cA)} ${JSON.stringify(eA)})`);
  const nB = await vencido(), [, cB] = await conAgarre(nB, [() => seguro(LD.barrerDerechos()), () => seguro(LD.contestar(AX, nB, contra()))]), eB = await estado(nB);
  ok(!cB.ok && /ya se cerró/.test(msg(cB)) && /already closed/.test(cB.msg.en) && eB.cerrado && eB.casos === 0, `(3) llega justo después: se le dice que ya se cerró (${msg(cB)} ${JSON.stringify(eB)})`);
  const rar3 = []; for (let i = 0; i < 8; i++) { const n = await vencido(), [c] = await Promise.all([duerme(i * 4).then(() => seguro(LD.contestar(AX, n, contra()))), seguro(LD.barrerDerechos())]), e = await estado(n); if (c.ok ? e.cerrado || e.casos !== 1 : !e.cerrado || !/ya se cerró/.test(msg(c))) rar3.push(`${msg(c)} ${JSON.stringify(e)}`); }
  ok(!rar3.length, `(3) sueltas a la vez, 8 veces: o entró y sigue abierto, o se cerró y se le dijo ${rar3.join(' | ')}`);

  // (4) Juntar dos cuentas con un caso de reincidencia abierto.
  const FU = cargaApp('lib/datos/fusionar.ts'), junta = (de, a) => D.tx((c) => FU.fusionar(c, { desde: de, hacia: a, pidio: S1, aprobo: S2, motivo: 'La misma persona', cambio: null }));
  const reincide = async (u, n) => { for (let i = 0; i < n; i++) { const p = await pub(`De una cuenta ${i}`, u); await acepta(await man(`/comunidad/p/${p}`)); } }, casosDe = async (...u) => (await q(`select id::text, subject_id as de, status, decision from queue_items where queue = 'dmca' and subject_kind = 'user' and subject_id = any ($1::text[]) and status = 'open'`, [u])).rows;
  const G1 = await persona('Unae'), G2 = await persona('Unad'); await reincide(G1, 3); const c1g = await casosDe(G1, G2), f1g = await junta(G1, G2), c1h = await casosDe(G1, G2);
  ok(c1g.length === 1 && f1g.ok && c1h.length === 1 && c1h[0].de === G2, `(4) el caso de la que se va pasa a la que queda, uno solo (${f1g.msg ?? ''} ${JSON.stringify(c1h)})`);
  const suyos = []; for (const u of [G1, G2]) for (const a of ['dejar', 'cerrar']) suyos.push(msg(await como(equipo(u), () => AC.decidirReincide(c1h[0]?.id ?? '0', a, 'Es mío')))); ok(suyos.every((x) => /tuyo/.test(x)), `(4) y no lo decide ninguna de sus cuentas (${[...new Set(suyos)].join(' | ')})`);
  const kg = await CO.caso(E1, c1h[0]?.id ?? '0'), ci = await como(E1, () => AC.decidirReincide(c1h[0]?.id ?? '0', 'cerrar', 'Tres avisos aceptados')); ok(kg?.dmca?.n === 3 && ci.ok && (await uno('users', G2)).status === 'banned' && (await uno('users', G1)).status === 'merged', `(4) al cerrarla se cierra la cuenta que queda (${msg(ci)})`);
  const H1 = await persona('Dose'), H2 = await persona('Dosd'); await reincide(H1, 3); await reincide(H2, 3); const c2g = await casosDe(H1, H2), f2g = await junta(H1, H2), c2h = await casosDe(H1, H2), viejo = await uno('queue_items', c2g.find((x) => x.de === H1)?.id ?? 0);
  ok(c2g.length === 2 && f2g.ok && c2h.length === 1 && c2h[0].de === H2 && viejo?.decision === 'fusion' && (await CO.caso(E1, c2h[0].id)).dmca.n === 6, `(4) con un caso en cada una queda uno, con todo lo de las dos (${JSON.stringify(c2h)} ${viejo?.decision})`);
  const J1 = await persona('Trese'), J2 = await persona('Tresd'); await reincide(J1, 2); await reincide(J2, 1); const c3g = await casosDe(J1, J2), f3g = await junta(J1, J2), c3h = await casosDe(J1, J2);
  ok(!c3g.length && f3g.ok && c3h.length === 1 && c3h[0].de === J2, `(4) y si juntas llegan al número, se abre el caso sobre la que queda (${JSON.stringify(c3h)})`);

  // (5) Las mismas cosas en orden inverso, aceptadas a la vez.
  const rar5 = [], K1 = malas.length;
  for (let i = 0; i < 8; i++) { const cosas = [await dosCosas(), await dosCosas(), await dosCosas()], urls = cosas.flatMap((x) => x.urls), a = await mandar(base(urls)), b = await mandar(base([...urls].reverse())), qa = await caso(a.numero), qb = await caso(b.numero);
    await q(`update queue_items set status = 'decided', decision = 'dejar', reason = 'x', decided_by = $2, decided_at = now() where queue = 'dmca' and subject_kind in ('user', 'business') and subject_id = any ($1::text[]) and status = 'open'`, [[AX, AYY, INM], S1]);
    const [ra, rb] = await Promise.all([seguro(como(E1, () => AC.decidirDmca(qa, 'aceptar', 'Completo'))), seguro(como(equipo(S2), () => AC.decidirDmca(qb, 'aceptar', 'Completo')))]); const V = (await Promise.all(cosas.map((x) => x.ven()))).flat();
    const abiertos = +(await q1(`select count(*) n from queue_items where queue = 'dmca' and subject_kind in ('user', 'business') and subject_id = any ($1::text[]) and status = 'open'`, [[AX, AYY, INM]])).n;
    if (!ra.ok || !rb.ok || V.some((v) => v) || abiertos !== 3) rar5.push(`${msg(ra)} / ${msg(rb)} ${V} ${abiertos}`);
    await levanta(a.numero); await levanta(b.numero); if (!(await Promise.all(cosas.map((x) => x.ven()))).flat().every((v) => v)) rar5.push('no volvió todo'); }
  ok(!rar5.length && malas.length === K1, `(5) dos avisos sobre lo mismo en orden inverso, aceptados a la vez 8 veces: los dos entran y nadie se traba ${rar5.slice(0, 2).join(' | ')}`);
  ok(!malas.length, `y ninguna de las de antes se trabó ni explotó ${[...new Set(malas)].slice(0, 3).join(' | ')}`);

  console.log('8g · Dos avisos sobre lo mismo y las copias');
  {
  // (6) Cada cosa se suelta, se retiene o se acepta de una en una: el segundo aviso ya ve lo que hizo el primero.
  const K6 = malas.length, rar6 = [], suelta = (n) => seguro(levanta(n)), dosAv = async (urls) => { const a = await mandar(base(urls)), b = await mandar(base([...urls].reverse())); return [a.numero, b.numero]; };
  for (let i = 0; i < 8; i++) { const cosas = i < 4 ? [await dosCosas()] : [await dosCosas(), await dosCosas(), await dosCosas()], [a, b] = await dosAv(cosas.flatMap((x) => x.urls)); await acepta(a); await acepta(b);
    const [ra, rb] = await Promise.all([suelta(a), suelta(b)]), V = (await Promise.all(cosas.map((x) => x.ven()))).flat(); if (!ra.ok || !rb.ok || !V.every((v) => v)) rar6.push(`${i}: ${msg(ra)} / ${msg(rb)} ${V}`); }
  ok(!rar6.length, `(6) levantar a la vez dos avisos sobre lo mismo, en orden inverso, 8 veces: todo se ve otra vez ${rar6.length} mal · ${rar6.slice(0, 2).join(' | ')}`);
  const marca = async (n) => (await q(`select i.held, i.status from dmca_items i join dmca_notices x on x.id = i.notice_id where x.number = $1`, [n])).rows, rar7 = { aceptar: [], no: [], contra: [], silencio: [] };
  for (let i = 0; i < 5; i++) {
    { const x = await dosCosas(), [a, b] = await dosAv(x.urls); await acepta(a); const qb = await caso(b), [ra, rb] = await Promise.all([suelta(a), seguro(como(equipo(S2), () => AC.decidirDmca(qb, 'aceptar', 'Completo')))]), V = await x.ven(); await levanta(b); const W = await x.ven();
      if (!ra.ok || !rb.ok || V.some((v) => v) || !W.every((v) => v)) rar7.aceptar.push(`${msg(ra)} / ${msg(rb)} ${V} · ${W}`); }
    // El otro aviso se había aceptado a medias (la marca puesta, el caso abierto) y no procede.
    { const x = await dosCosas(), [a, b] = await dosAv(x.urls); await acepta(a); const qb = await caso(b); await q(`update dmca_items set held = true where notice_id = $1`, [(await aviso1(b)).id]);
      const [ra, rb] = await Promise.all([suelta(a), seguro(como(equipo(S2), () => AC.decidirDmca(qb, 'no', 'No procede este')))]), V = await x.ven(); if (!ra.ok || !rb.ok || !V.every((v) => v) || (await marca(b)).some((y) => y.held)) rar7.no.push(`${msg(ra)} / ${msg(rb)} ${V}`); }
    { const p = await pub('Dos avisos y una respuesta', AX), [a, b] = await dosAv([`${URL}/comunidad/p/${p}`]); await acepta(a); await acepta(b); await LD.contestar(AX, a, contra()); const qa = await caso(a, 'dmca_counter'); await como(E1, () => AC.decidirContra(qa, 'carta', 'Por carta'));
      await dueno([[`update dmca_counters set from_on = current_date - 3, until_on = current_date + 5 where notice_id = $1`, [(await aviso1(a)).id]]]); const [ra, rb] = await Promise.all([seguro(como(E1, () => AC.decidirContra(qa, 'mostrar', 'Se cumplió el plazo'))), suelta(b)]); if (!ra.ok || !rb.ok || (await uno('com_posts', p)).status !== 'visible') rar7.contra.push(`${msg(ra)} / ${msg(rb)}`); }
    { const p = await pub('Dos avisos y silencio', AX), [a, b] = await dosAv([`${URL}/comunidad/p/${p}`]); await acepta(a); await acepta(b); await dueno([[`update dmca_notices set decided_at = now() - interval '40 days' where number = $1`, [b]]]); const [ra] = await Promise.all([suelta(a), seguro(LD.barrerDerechos())]), e = await estado(b);
      if (!ra.ok || !e.cerrado || (await uno('com_posts', p)).status !== 'hidden' || !(await marca(b)).every((y) => y.held)) rar7.silencio.push(`${msg(ra)} ${JSON.stringify(e)}`); }
  }
  ok(!rar7.aceptar.length, `(6) levantar uno mientras se acepta el otro, 5 veces: queda oculto por el otro, y al levantarlo se ve ${rar7.aceptar.slice(0, 2).join(' | ')}`);
  ok(!rar7.no.length, `(6) levantar uno mientras el otro no procede: se ve ${rar7.no.length} mal ${rar7.no.slice(0, 2).join(' | ')}`);
  ok(!rar7.contra.length, `(6) mostrar por la respuesta de quien lo publicó mientras se levanta el otro: se ve ${rar7.contra.length} mal ${rar7.contra.slice(0, 2).join(' | ')}`);
  ok(!rar7.silencio.length, `(6) levantar uno mientras el otro se cierra por silencio: sigue oculto por el que se cerró ${rar7.silencio.slice(0, 2).join(' | ')}`);
  ok(malas.length === K6, `(6) y nadie se trabó con los candados de antes ${malas.slice(K6, K6 + 3).join(' | ')}`);

  // (7) Lo que oculta un aviso no se copia ni se vuelve a crear desde su fila; lo demás se copia y se dice cuántas no.
  const POR = /^Está oculto por un aviso de derechos de autor\./, PORen = /^It’s hidden by a copyright notice\./, dice = (r) => r?.msg?.es ?? r?.mensaje?.es ?? r?.mensaje ?? '', porAviso = (r) => !r.ok && POR.test(dice(r)) && PORen.test((r.msg ?? r.mensaje)?.en ?? ''), NOC = /^No se copiaron: 1\. Está oculto por un aviso/, NOCen = /^Not copied: 1\. It’s hidden by a copyright notice/;
  const Z = await negocio('copias'); await q(`update business_stats_cache set plan = 'pro' where business_id = $1`, [Z]); const EVL = cargaApp('lib/evt.ts'), FC = cargaApp('lib/fotos-catalogo.ts'), cuantos = async (t) => +(await q1(`select count(*) n from ${t} where business_id = $1`, [Z])).n;
  const plato = async (n, f = []) => (await q1(`insert into items (business_id, module, name, price_cents, sell, status, photos) values ($1, 'menu', jsonb_build_object('es', $2::text, 'en', $2::text), 900, true, 'live', $3) returning id::text`, [Z, n, f])).id, urlDe = (id) => `/medios/n/${id}.jpg`;
  // La misma imagen en dos filas (la de la galería y su copia en una novedad): el aviso retiene una de las dos.
  const NC = await novedad(Z, `Con copia ${RUN}`), copiaRet = async () => { const g = await foto('business', Z, DU), k = crypto.randomUUID(); await q(`insert into media (id, owner_kind, owner_id, url, status, uploaded_by) values ($1::uuid, 'post', $2, $3, 'visible', $4)`, [k, NC, urlDe(g), DU]);
    const n = await man(`/comunidad/p/${await pub('Para su foto')}`); await acepta(n); await dueno([[`update dmca_items set kind = 'media', target_id = $2 where notice_id = $1`, [(await aviso1(n)).id, k]], [`update media set status = 'removed', removed_reason = 'admin', removed_note = $2, removed_at = now() where id = $1`, [k, `Aviso de derechos de autor ${n}`]]]); return g; },
    manNov = async (id) => { const n = (await mandar(base([{ url: `${URL}/n/${Z}`, detalle: 'El texto de la novedad' }]))).numero, qi = await caso(n), it = (await CO.caso(E1, qi)).dmca.S.find((x) => x.kind === 'page'); await como(E1, () => AC.senalarDmca(qi, it.id, `post:${id}`, 'Es esta')); return n; };
  const PL = await plato('Para copiar'), nPL = await man(`/n/${Z}?producto=${PL}`); await acepta(nPL); const antesP = await cuantos('items'), d1 = await duena(() => HO.platoDuplicar(Z, PL)), trasP = await cuantos('items'); await levanta(nPL); const d2 = await duena(() => HO.platoDuplicar(Z, PL));
  ok(porAviso(d1) && antesP === trasP && d2.ok && !d2.aviso && (await uno('items', d2.id)).status === 'live', `(7) duplicar un plato o un producto que oculta un aviso: no, con el mismo texto; al levantarlo, sí (${dice(d1)} · ${d2.ok})`);
  const GA = await foto('business', Z, DU), GB = await foto('business', Z, DU), GR = await copiaRet(), PF = await plato('Con dos fotos', [urlDe(GR), urlDe(GA)]), d3 = await duena(() => HO.platoDuplicar(Z, PF)), cf3 = d3.id ? (await uno('items', d3.id)).photos : [];
  ok(d3.ok && NOC.test(d3.aviso?.es ?? '') && NOCen.test(d3.aviso?.en ?? '') && cf3.join() === urlDe(GA), `(7) duplicar un plato con una foto retenida: se copia sin ella y dice cuántas no (${d3.aviso?.es} ${cf3.length})`);
  const SEC = (await q1(`insert into item_sections (business_id, module, name, sort) values ($1, 'menu', '{"es":"Platos","en":"Dishes"}', 1) returning id::text`, [Z])).id;
  const g3 = await duena(() => HO.platoGuardar(Z, PL, { name: 'Para copiar', sec: SEC, price: 9, sell: true, ch: ['pick'], ago: false, photos: [urlDe(GR)] })), g4 = await duena(() => HO.platoGuardar(Z, PL, { name: 'Para copiar', sec: SEC, price: 9, sell: true, ch: ['pick'], ago: false, photos: [urlDe(GB)] }));
  ok(porAviso(g3) && g4.ok, `(7) poner esa foto en otro plato: no; otra, sí (${dice(g3)} · ${g4.ok} ${dice(g4)})`);
  const fc = async (u, itemId = null) => FC.fotosPorAviso?.(db, { negocio: Z, userId: DU, itemId, fotos: [u] }), fc1 = await fc(urlDe(GR)), fc2 = await fc(urlDe(GB)), fc3 = await fc(urlDe(GR), PF);
  ok(POR.test(fc1?.es ?? '') && fc2 === null && fc3 === null, `(7) ni en una propiedad, un auto, un servicio, un oficio o una renta; lo que ya tenía puesto se guarda igual (${fc1?.es} · ${fc2} · ${fc3})`);
  const FM = (await q1(`select c.format from event_format_categories c join event_formats f on f.key = c.format join businesses b on b.id = $1 and c.category_id = b.category_id order by c.format limit 1`, [Z])).format, evento = async (n) => (await q1(`insert into events (business_id, city_id, title, slug, entry, format, start_date, start_min, end_min, status, approved_at, approved_by) select $1, 'hzl', jsonb_build_object('es', $2::text, 'en', $2::text), $3, 'free', $6, current_date + 20, 1200, 1320, 'live', now(), $4::uuid from events where id = $5::bigint returning id::text, slug`, [Z, `Noche ${n}`, `noche-${n}-${RUN}`, S2, EV.id, FM])), rep = (id) => EVL.repetirEvento({ userId: DU, negocio: Z }, id);
  const E8 = await evento('uno'), n8 = await man(`/eventos/${E8.slug}`); await acepta(n8); const antesE = await cuantos('events'), e1 = await rep(E8.id), trasE = await cuantos('events'); await levanta(n8); const e2 = await rep(E8.id);
  ok(porAviso(e1) && antesE === trasE && e2.ok && !e2.aviso, `(7) repetir otro día un evento que oculta un aviso: no; al levantarlo, sí (${dice(e1)} · ${e2.ok} ${dice(e2)})`);
  const E9 = await evento('dos'), FE = await foto('event', E9.id, DU), FE2 = await foto('event', E9.id, DU), n9 = await man(`/medios/n/${FE}.jpg`); await acepta(n9); const e3 = await rep(E9.id), fe3 = (await q(`select url from media where owner_kind = 'event' and owner_id = $1`, [e3.id ?? '0'])).rows.map((x) => x.url);
  ok(e3.ok && NOC.test(e3.aviso?.es ?? '') && NOCen.test(e3.aviso?.en ?? '') && fe3.join() === urlDe(FE2), `(7) repetir un evento con una foto retenida: se copia sin ella y dice cuántas no (${e3.aviso?.es} ${fe3.length} ${dice(e3)})`);
  const nov = (o) => NOV.guardarNovedad(Z, { kind: 'novedad', title: `Copia ${RUN}`, body: 'Texto', link: 'none', audience: 'all', ends: '24h', ...o }, DU), NO = await novedad(Z, `Original ${RUN}`), nn = await manNov(NO); await acepta(nn);
  const antesN = await cuantos('business_posts'), v1 = await nov({ de: NO }), v2 = await nov({ fotos: [GB, GR] }), trasN = await cuantos('business_posts'); await levanta(nn); const v3 = await nov({ de: NO }), v4 = await nov({ fotos: [GB] });
  ok(porAviso(v1) && v3.ok, `(7) duplicar una novedad que oculta un aviso: no; al levantarlo, sí (${dice(v1)} · ${v3.ok} ${dice(v3)})`);
  ok(porAviso(v2) && antesN === trasN && v4.ok, `(7) una novedad con una foto retenida de la galería: no; con otra, sí (${dice(v2)} · ${v4.ok} ${dice(v4)})`);
  const nPL2 = await man(`/n/${Z}?producto=${PL}`), n10 = await man(`/eventos/${E8.slug}`); await acepta(nPL2); await acepta(n10); const v5 = await nov({ kind: 'oferta', link: 'item', item: PL, now: 5 }), v6 = await nov({ link: 'event', evento: E8.id }), v7 = await nov({ link: 'event', evento: E9.id });
  ok(porAviso(v5) && porAviso(v6) && v7.ok, `(7) ni una novedad hecha con ese producto o ese evento (${dice(v5)} · ${dice(v6)} · ${v7.ok} ${dice(v7)})`);
  const VO = (await q1(`insert into job_postings (business_id, city_id, title, kind, pay_from_cents, days, start_min, end_min, status, published_at, created_by) values ($1, 'hzl', '{"es":"Mesera","en":"Server"}', 'ft', 1500, '{1,2}', 540, 1020, 'live', now(), $2) returning id::text`, [Z, DU])).id, vac = (o) => JO.guardarVacante(Z, { t0: 'Mesera otra', kind: 'ft', lo: 15, tips: false, days: [1], start: 540, end: 1020, openings: 1, les: 'need', len: 'no', req: [], ben: [], pub: true, ...o }, DU);
  const nv = await man(`/n/${Z}/empleo/${VO}`); await acepta(nv); const antesV = await cuantos('job_postings'), j1 = await vac({ de: VO }), trasV = await cuantos('job_postings'); await levanta(nv); const j2 = await vac({ de: VO });
  ok(porAviso(j1) && antesV === trasV && j2.ok, `(7) duplicar una vacante que oculta un aviso: no; al levantarlo, sí (${nv} ${dice(j1)} · ${j2.ok} ${dice(j2)})`);
  }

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
  await dueno([[`update dmca_notices set closed_at = now() - interval '37 months' where number = $1`, [ad.numero]]]); await LD.retenerDerechos();
  const m10 = await q1(`select n.reason a, (select max(k.reason) from dmca_counters k where k.notice_id = n.id) b, (select max(x.reason) from queue_items x where x.queue = 'dmca' and ((x.subject_kind = 'dmca_notice' and x.subject_id = n.id::text) or (x.subject_kind = 'dmca_counter' and x.subject_id in (select k.id::text from dmca_counters k where k.notice_id = n.id)))) c from dmca_notices n where n.number = $1`, [ad.numero]);
  ok(m10.a === null && m10.b === null && m10.c === null, '(10) y con ellos los motivos que escribió el equipo');
  ok((await correos(a1.numero)).every((x) => !x.private_enc && x.private_purged_at), 'y el correo guardado, a los 7 días');
  ok(!secreto.test(await todo()) && !/Calle Autora/.test(await todo()), 'al final, nada en claro en ninguna tabla');
  } catch (e) { mal++; console.log('  ✗ se cortó:', e.stack?.split('\n').slice(0, 4).join(' | ')); }
  // Deja la semilla como estaba.
  const ids = (await dueno([[`select id::text from dmca_notices where work like '%' || $3 or work is null or id in (select notice_id from dmca_items where user_id = any ($1::uuid[]) or business_id = any ($2::text[]))`, [U, BIZ, RUN]]])).rows.map((x) => x.id);
  await dueno([
    [`delete from queue_items where queue = 'dmca' and ((subject_kind = 'dmca_notice' and subject_id = any ($1::text[])) or (subject_kind = 'dmca_counter' and subject_id in (select id::text from dmca_counters where notice_id = any ($1::bigint[]))))`, [ids]],
    [`delete from queue_items where subject_id = any ($1::text[]) or (subject_kind = 'appeal' and subject_id in (select id::text from appeals where user_id = any ($2::uuid[])))`, [[...U, ...BIZ], U]],
    [`delete from dmca_private where (ref_kind = 'aviso' and ref_id = any ($1::bigint[])) or (ref_kind = 'contra' and ref_id in (select id from dmca_counters where notice_id = any ($1::bigint[])))`, [ids]],
    [`delete from email_outbox where tpl = 'dmca' and ref_id = any ($1::text[])`, [ids]], [`delete from dmca_items where notice_id = any ($1::bigint[])`, [ids]], [`delete from dmca_counters where notice_id = any ($1::bigint[])`, [ids]], [`delete from dmca_notices where id = any ($1::bigint[])`, [ids]],
    [`delete from audit_entries where actor_id = any ($1::text[]) or (target_kind = 'dmca_notice' and target_id = any ($2::text[]))`, [U, ids]], [`delete from staff_reads where staff_id = any ($1::uuid[])`, [U]], [`delete from notifications where user_id = any ($1::uuid[]) or tpl like '%dmca%'`, [U]], [`delete from appeals where user_id = any ($1::uuid[])`, [U]],
    [`delete from sanctions where target_id = any ($1::text[])`, [U]], [`delete from staff_members where user_id = any ($1::uuid[])`, [U]], [`delete from media where uploaded_by = any ($1::uuid[])`, [U]], [`delete from com_posts where author_user_id = any ($1::uuid[])`, [U]],
    [`delete from help_requests where business_id = any ($1::text[])`, [BIZ]], [`delete from queue_items where queue = 'estafa' and business_id = any ($1::text[])`, [BIZ]], [`delete from sanctions where target_id = any ($1::text[])`, [BIZ]], [`delete from account_merges where from_user_id = any ($1::uuid[])`, [U]], [`delete from user_stats_cache where user_id = any ($1::uuid[])`, [U]],
    [`delete from operations where business_id = any ($1::text[])`, [BIZ]], ...['vehicle_listings', 'property_listings', 'dealer_settings', 'job_postings', 'reviews'].map((t) => [`delete from ${t} where business_id = any ($1::text[])`, [BIZ]]), [`delete from event_changes where event_id in (select id from events where business_id = any ($1::text[]))`, [BIZ]], [`delete from events where business_id = any ($1::text[])`, [BIZ]], [`delete from post_comments where user_id = any ($1::uuid[])`, [U]], [`delete from com_comments where author_user_id = any ($1::uuid[])`, [U]],
    [`delete from photo_text_refs where media_id not in (select id from media) and tabla = 'items' and fila in (select id::text from items where business_id = any ($1::text[]))`, [BIZ]], [`delete from business_posts where business_id = any ($1::text[])`, [BIZ]], [`delete from items where business_id = any ($1::text[])`, [BIZ]], [`delete from item_sections where business_id = any ($1::text[])`, [BIZ]], [`delete from business_members where business_id = any ($1::text[])`, [BIZ]], [`delete from business_stats_cache where business_id = any ($1::text[])`, [BIZ]], [`delete from businesses where id = any ($1::text[])`, [BIZ]],
    [`delete from rate_counters where scope like 'dmca_%'`, []], [`delete from users where id = any ($1::uuid[])`, [U]],
  ]);
  const quedan = await q1(`select (select count(*) from dmca_notices where id = any ($1::bigint[]))::int + (select count(*) from users where id = any ($2::uuid[]))::int + (select count(*) from businesses where id = any ($3::text[]))::int as n`, [ids, U, BIZ]);
  ok(quedan.n === 0, 'la semilla queda como estaba');
  console.log(`${bien} bien · ${mal} mal`);
  fin = true; await db.end().catch(() => 0); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
