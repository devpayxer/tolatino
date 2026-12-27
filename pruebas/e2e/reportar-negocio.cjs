// 23 dic (carril Confianza, pieza 1) · Reportar un negocio y una propiedad, y decidir su caso en Colas › Negocios reportados. Con las acciones y lecturas REALES del
// servidor (cargarApp), los avisos reales (la campana) y el rol de la app en la base; la sesión y la caché de Next son dobles. Sin navegador ni servidor. Crea lo suyo.
//   1. Reportar: sin cuenta pide entrar; lo suyo no (dueño, equipo, su otra cuenta); lo que no se ve «ya no está»; la nota tapada; 5 a la vez = un caso con 5
//      reportes; la misma dos veces = 1; el tope del día, también a la vez; «estafa» entra con prioridad alta.
//   2. Decidir: ni quien es del negocio, ni otra ciudad, ni sin neg:retirar (ocultar); el caso no dice quién reportó; se queda, se oculta y ya no está cierran todo
//      y avisan una vez a cada persona; al dueño, solo el motivo; reportar otra vez reabre; dos deciden a la vez; reportar mientras se decide.
// Uso: node pruebas/e2e/reportar-negocio.cjs. Al revés del guardián: alrevesReporteNegocio.
require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto');
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db(), q = (s, v) => db.query(s, v), q1 = async (s, v) => (await db.query(s, v)).rows[0];
db.on('connect', (c) => { c.query('set session authorization tolatino_app').catch(() => undefined); });
let bien = 0, mal = 0; const ok = (c, m) => { if (c) bien++; else mal++; console.log(`  ${c ? '✓' : '✗'} ${m}`); };
process.on('beforeExit', () => { console.error('✗ reportar-negocio no terminó'); process.exit(1); });
const S = { staff: null }, { AsyncLocalStorage } = require('async_hooks'), QUIEN = new AsyncLocalStorage();
const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, JSON.stringify(a.before ?? null), JSON.stringify(a.after ?? null), a.reason ?? null]);
const yo = async () => { const u = QUIEN.getStore(); return u ? { id: u, first_name: 'Prueba' } : null; };
const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/admin.ts': { staff: async () => QUIEN.getStore()?.role ? QUIEN.getStore() : S.staff, auditar, requerir: async () => S.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
  'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, yo, usuarioActual: yo }, 'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined } };
const equipo = (id, puede = () => true, cities = []) => ({ id, role: 'admin', roleName: 'Admin', first_name: 'Equipo', cities, ciudadesRol: cities, ciudadVista: null, colas: ['repNeg', 'rep'], puede });

(async () => {
  const T = telefonosLibres('570555', 24);
  const persona = async (n, vieja = true) => (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, lang, is_test, created_at) values ($1, now(), $2, $3, 'hzl', 'es', true, now() - $4::interval) returning id::text`, [`+1${T.shift()}`, n, `Zurita${RUN}`, vieja ? '30 days' : '1 hour'])).id;
  const A = await persona('Ada'), B = await persona('Beto'), DU = await persona('Duena'), EM = await persona('Empleado'), V = []; for (let i = 0; i < 6; i++) V.push(await persona(`Vecino${i}`));
  const AR = cargarApp('apps/web/app/(app)/n/[id]/acciones-reportar.ts', STUBS), AC = cargarApp('apps/web/app/admin/acciones-colas.ts', STUBS), CO = cargarApp('apps/web/lib/admin-colas.ts', STUBS), AN = cargarApp('apps/web/app/admin/acciones-negocios.ts', STUBS);
  const rep = (u, k, id, m = 'falso', nota = '') => QUIEN.run(u, () => AR.contenidoReportar(k, id, m, nota));
  const negocio = async (n, cat = null) => { const id = `rep-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, address, geo, status, origin, owner_user_id)
      select $1, 'hzl', coalesce($4, category_id), $2, address, geo, 'active', origin, $3 from businesses where city_id = 'hzl' and status = 'active' and address is not null order by id limit 1`, [id, `Reporte ${n} ${RUN}`, DU, cat]);
    await q(`insert into business_stats_cache (business_id, plan) values ($1, 'free') on conflict (business_id) do nothing`, [id]);
    await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'owner', 'Duena', 'active', '{}')`, [id, DU]); return id; };
  const propiedad = async (biz, n) => { const id = (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, sell, status) values ($1, 'svc', $2, 90000, 'renta', true, 'live') returning id::text`, [biz, JSON.stringify({ es: `Casa ${n}`, en: `House ${n}` })])).id;
    await q(`insert into property_listings (item_id, business_id, city_id, kind, rent_cents, zip) values ($1::bigint, $2, 'hzl', 'casa', 90000, '18201')`, [id, biz]); return id; };
  const casos = async (k, id, st = 'open') => (await q(`select id::text, priority, decision from queue_items where queue = 'repNeg' and subject_kind = $1 and subject_id = $2 and status = $3 order by queue_items.id`, [k, id, st])).rows;
  const reps = async (k, id, st = 'open') => +(await q1(`select count(*) n from content_reports where target_kind = $1 and target_id = $2 and status = $3`, [k, id, st])).n;
  const avisos = async (u, tpl) => (await q(`select title, body from notifications where user_id = $1 and tpl = $2 order by id`, [u, tpl])).rows;
  const msg = (r) => r.msg?.es ?? r.mensaje ?? '';

  console.log('1 · Reportar');
  ok((await q1(`select session_user u`)).u === 'tolatino_app', 'la prueba entra a la base con el rol de la app');
  const N = await negocio('uno');
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Empleado', 'active', '{}')`, [N, EM]);
  ok(/Entra/.test(msg(await rep(null, 'business', N))), 'sin cuenta: pide entrar');
  ok(/lo tuyo no se reporta/.test(msg(await rep(DU, 'business', N))), 'la dueña no reporta lo suyo');
  ok(/lo tuyo no se reporta/.test(msg(await rep(EM, 'business', N))), 'ni quien trabaja ahí, aunque no use el panel');
  const OTRA = await persona('Otra'); await q(`update users set merged_into = $2, status = 'merged' where id = $1`, [DU, OTRA]).catch(async () => q(`update users set merged_into = $2 where id = $1`, [DU, OTRA]));
  ok(/lo tuyo no se reporta/.test(msg(await rep(OTRA, 'business', N))), 'ni la cuenta con la que se juntó la de la dueña');
  await q(`update users set merged_into = null, status = 'active' where id = $1`, [DU]);
  ok(!(await rep(V[0], 'business', N, 'nodisp')).ok && !(await rep(V[0], 'business', N, 'spam')).ok && !(await rep(V[0], 'user', V[1])).ok, 'un motivo de otra cosa, o un tipo que no va por aquí: no');
  ok(await reps('business', N) === 0 && (await casos('business', N)).length === 0, 'nada de eso dejó reporte ni caso');
  const cinco = await Promise.all(V.slice(0, 5).map((v, i) => rep(v, 'business', N, i === 3 ? 'estafa' : 'falso', i === 0 ? 'Me pidieron mi seguro social 123-45-6789 para apartar' : '')));
  const c1 = await casos('business', N);
  ok(cinco.every((r) => r.ok && !r.ya) && c1.length === 1 && await reps('business', N) === 5, '5 personas a la vez: un caso con 5 reportes');
  ok(c1[0].priority === 'alta', 'uno dice «estafa»: el caso va con prioridad alta');
  const dos = await Promise.all([1, 2, 3].map(() => rep(V[0], 'business', N)));
  ok(dos.every((r) => r.ok && r.ya) && await reps('business', N) === 5, 'la misma persona otra vez (y a la vez): cuenta una');
  const nota = (await q1(`select note from content_reports where target_kind = 'business' and target_id = $1 and reporter_user_id = $2`, [N, V[0]])).note;
  ok(!/6789|123-45/.test(nota) && /tapado/.test(nota) && /apartar/.test(nota), 'la nota entra tapada');
  ok((await q1(`select status from businesses where id = $1`, [N])).status === 'active', 'sigue visible: nada se oculta solo');
  for (const st of ['hidden', 'suspended', 'closed', 'draft']) { await q(`update businesses set status = $2 where id = $1`, [N, st]); ok(/ya no está/.test(msg(await rep(V[5], 'business', N))), `un negocio ${st}: «ya no está»`); }
  await q(`update businesses set status = 'active' where id = $1`, [N]);
  await q(`update businesses set city_id = 'alw', status = 'hidden' where id = $1`, [N]);
  ok(/ya no está/.test(msg(await rep(V[5], 'business', N))), 'de otra ciudad y que no se ve: «ya no está»');
  await q(`update businesses set city_id = 'hzl', status = 'active' where id = $1`, [N]);
  const IN = await negocio('inm', 'NEG-INMUEBLE'), P = await propiedad(IN, 'uno'), P2 = await propiedad(IN, 'dos');
  ok(/lo tuyo no se reporta/.test(msg(await rep(DU, 'property', P))), 'su propiedad tampoco');
  for (const [s, t] of [[`update items set status = 'hidden' where id = $1::bigint`, 'oculta'], [`update items set status = 'live', sell = false where id = $1::bigint`, 'que no está a la vista']]) { await q(s, [P2]); ok(/ya no está/.test(msg(await rep(V[0], 'property', P2))), `una propiedad ${t}: «ya no está»`); }
  await q(`update items set status = 'live', sell = true where id = $1::bigint`, [P2]); await q(`update property_listings set status = 'rented' where item_id = $1::bigint`, [P2]);
  ok(/ya no está/.test(msg(await rep(V[0], 'property', P2))) && /ya no está/.test(msg(await rep(V[0], 'property', '0' + P))) && /ya no está/.test(msg(await rep(V[0], 'property', '999999999999'))), 'rentada, con el número escrito de otra forma o que no existe: igual');
  await q(`update property_listings set status = 'available' where item_id = $1::bigint`, [P2]);
  ok((await rep(V[0], 'property', P, 'discrimina', 'Dice que sin niños')).ok && (await rep(V[1], 'property', P, 'nodisp')).ok && (await casos('property', P)).length === 1 && (await casos('property', P))[0].priority === 'alta', 'una propiedad: un caso, y «discrimina» va con prioridad alta');
  const M = await persona('Muchos'), NUEVA = await persona('Nueva', false), L = []; for (let i = 0; i < 12; i++) L.push(await negocio(`t${i}`));
  const r12 = await Promise.all(L.map((id) => rep(M, 'business', id)));
  ok(r12.filter((r) => r.ok).length === 10 && r12.filter((r) => /reportaste mucho|Llegaste a/.test(msg(r))).length === 2, `12 a la vez de la misma persona: entran 10 y las demás se frenan (${r12.filter((r) => r.ok).length})`);
  ok(+(await q1(`select count(*) n from content_reports where reporter_user_id = $1`, [M])).n === 10, 'y en la base hay 10');
  // Lo reportado en otro sitio (una publicación, una persona…) cuenta en el mismo tope.
  await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, reason) select 'post', 'x' || $2 || g, 'hzl', $1, 'spam' from generate_series(1, 10) g`, [NUEVA, RUN]);
  ok(!(await rep(NUEVA, 'business', L[0])).ok, 'el tope es uno solo: lo reportado en otros sitios también cuenta');

  console.log('2 · Decidir');
  const como = (s, f) => QUIEN.run(s, f), Q = c1[0].id;
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Beto', 'active', '{page}')`, [N, B]);
  ok(/negocio tuyo/.test(msg(await como(equipo(B), () => AC.decidirRepNeg(Q, 'mantener', 'Todo bien')))) && /tuyo/.test(msg(await como(equipo(B), () => AC.tomarCaso(Q)))), 'quien es de ese negocio ni lo decide ni lo toma');
  ok((await CO.caso(equipo(B), Q)).repNeg === null && /negocio tuyo/.test((await CO.listaCasos(equipo(B), { cola: 'repNeg' })).casos.find((x) => x.id === Q).sub), 'ni lee los motivos, las notas o cuántas personas: ni en el caso ni en la lista');
  ok(/También|también/.test(msg(await como(equipo(V[0]), () => AC.decidirRepNeg(Q, 'ocultar', 'Lo reporté yo', 'otra')))), 'quien lo reportó tampoco lo decide');
  const QP = (await casos('property', P))[0].id;
  await q(`insert into business_members (business_id, user_id, kind, display_name, status, panel_access) values ($1, $2, 'staff', 'Beto', 'active', '{page}')`, [IN, B]);
  ok(/negocio tuyo/.test(msg(await como(equipo(B), () => AC.decidirRepNeg(QP, 'ocultar', 'No', 'otra'))) ), 'tampoco el de una propiedad de su negocio');
  ok(!(await como(equipo(A, () => true, ['alw']), () => AC.decidirRepNeg(Q, 'mantener', 'x'))).ok && await CO.caso(equipo(A, () => true, ['alw']), Q) === null, 'de otra ciudad: ni lo ve ni lo decide');
  const sinRet = equipo(A, (s, a) => !(s === 'neg' && a === 'retirar'));
  ok(/no puede ocultar/.test(msg(await como(sinRet, () => AC.decidirRepNeg(Q, 'ocultar', 'Datos falsos', 'otra')))) && (await CO.caso(sinRet, Q)).puedeOcultar === false, 'sin permiso de retirar negocios no se oculta');
  ok(!(await como(equipo(A, (s, a) => !(s === 'colas' && a === 'aprobar')), () => AC.decidirRepNeg(Q, 'mantener', 'x'))).ok && !(await como(equipo(A), () => AC.decidirRepNeg(Q, 'mantener', '  '))).ok, 'sin permiso de decidir, o sin motivo: no');
  ok(/Todavía se ve/.test(msg(await como(equipo(A), () => AC.decidirRepNeg(Q, 'ya_no', 'Ya no')))), 'lo que todavía se ve no se cierra con «Ya no está»');
  const k = await CO.caso(equipo(A), Q), txt = JSON.stringify(k.repNeg);
  ok(k.repNeg.personas === 5 && k.repNeg.reportes.length === 5 && k.repNeg.cosa.vivo && !k.desconocido, 'el caso dice cuántas personas, los motivos y cómo está');
  ok(!V.some((v) => txt.includes(v)) && !txt.includes(`Zurita${RUN}`), 'y no dice quién reportó');
  const lista = (await CO.listaCasos(equipo(A), { cola: 'repNeg' })).casos.find((x) => x.id === Q);
  ok(lista && /Negocio reportado/.test(lista.title) && /Es una estafa · 5 reportes/.test(lista.sub), 'la lista dice el motivo más grave y cuántos');
  // Una cuenta que se juntó con otra es la misma persona: se le avisa una vez (a la que queda).
  await q(`update users set merged_into = $2 where id = $1`, [V[1], V[0]]);
  ok((await CO.caso(equipo(A), Q)).repNeg.personas === 4, 'dos cuentas de la misma persona cuentan una');
  const [d1, d2] = await Promise.all([como(equipo(A), () => AC.decidirRepNeg(Q, 'mantener', 'Lo comprobamos')), como(equipo(OTRA), () => AC.decidirRepNeg(Q, 'mantener', 'Lo comprobamos'))]);
  ok([d1, d2].filter((r) => r.ok).length === 1 && await reps('business', N) === 0 && await reps('business', N, 'dismissed') === 5, 'dos personas del equipo a la vez: decide una; se cierran los 5 reportes');
  ok((await avisos(V[0], 'rep_neg_no')).length === 1 && (await avisos(V[1], 'rep_neg_no')).length === 0 && (await avisos(V[2], 'rep_neg_no')).length === 1 && !/comprobamos/.test((await avisos(V[2], 'rep_neg_no'))[0].body), 'cada persona recibe un aviso, sin el motivo interno');
  await q(`update users set merged_into = null where id = $1`, [V[1]]);
  ok((await avisos(DU, 'biz_rep_oculto')).length === 0, 'si se queda, al dueño no se le dice nada');
  const otra = await rep(V[0], 'business', N, 'cerrado', 'NOTASECRETA'), c2 = await casos('business', N);
  ok(otra.ok && !otra.ya && c2.length === 1 && c2[0].id !== Q && await reps('business', N) === 1 && (await CO.caso(equipo(A), c2[0].id)).repNeg.antes === 1, 'reportar otra vez reabre el suyo y abre otro caso, que dice que hubo uno antes');
  ok(/seguridad o por otra cosa/.test(msg(await como(equipo(A), () => AC.decidirRepNeg(c2[0].id, 'ocultar', 'La página no dice la verdad')))), 'sin decir si es por seguridad o por otra cosa no se oculta (S-46)');
  ok((await como(equipo(A), () => AC.decidirRepNeg(c2[0].id, 'ocultar', 'La página no dice la verdad', 'otra'))).ok, 'ocultar');
  const nb = await q1(`select status, status_reason, status_by::text as por from businesses where id = $1`, [N]), av = await avisos(DU, 'biz_rep_oculto');
  ok(nb.status === 'hidden' && nb.status_reason === 'La página no dice la verdad' && nb.por === A && await reps('business', N, 'actioned') === 1 && (await casos('business', N)).length === 0, 'el negocio queda oculto con el motivo, el reporte y el caso, cerrados');
  ok(av.length === 1 && /no dice la verdad/.test(av[0].body) && !/NOTASECRETA|reporta|Vecino/i.test(av[0].body + av[0].title) && !/[{}]/.test(av[0].body + av[0].title), 'al dueño le llega el motivo; ni la nota ni quién lo reportó');
  ok((await avisos(V[0], 'rep_neg_ok')).length === 1 && (await q(`select 1 from audit_entries where target_id = $1 and action in ('negocio.ocultar', 'reporte.negocio.ocultar')`, [N])).rowCount === 2, 'quien reportó recibe el resultado y queda en la auditoría');
  // Una propiedad.
  ok((await como(equipo(A), () => AC.decidirRepNeg(QP, 'ocultar', 'Excluye a familias', 'otra'))).ok && (await q1(`select status from items where id = $1::bigint`, [P])).status === 'hidden' && (await avisos(DU, 'biz_rep_oculto')).length === 2 && (await avisos(V[1], 'rep_neg_ok')).length === 1, 'ocultar una propiedad: sale, el dueño recibe el motivo y quienes reportaron, el resultado');
  ok((await q1(`select status from businesses where id = $1`, [IN])).status === 'active' && (await q1(`select status from items where id = $1::bigint`, [P2])).status === 'live', 'y solo esa: el negocio y la otra propiedad siguen');
  // Ya no está: lo ocultaron desde la ficha 360 con el caso abierto.
  await rep(V[2], 'business', L[11]); await rep(V[2], 'property', P2);
  const q11 = (await casos('business', L[11]))[0].id, qp2 = (await casos('property', P2))[0].id; S.staff = equipo(A);
  ok((await AN.cambiarEstado(L[11], 'hidden', 'Desde la ficha', 'otra')).ok && /ya no se ve/i.test(msg(await como(equipo(A), () => AC.decidirRepNeg(q11, 'mantener', 'x bien')))) && /ya no se ve/i.test(msg(await como(equipo(A), () => AC.decidirRepNeg(q11, 'ocultar', 'x bien', 'otra')))), 'si ya se ocultó desde la ficha 360, el caso lo dice y no se decide otra cosa');
  ok((await CO.caso(equipo(A), q11)).repNeg.cosa.estado === 'oculto' && (await como(equipo(A), () => AC.decidirRepNeg(q11, 'ya_no', 'Ya no se ve'))).ok && (await avisos(V[2], 'rep_neg_ya')).length === 1, '«Ya no está» lo cierra y avisa');
  await q(`update property_listings set status = 'rented' where item_id = $1::bigint`, [P2]);
  ok((await CO.caso(equipo(A), qp2)).repNeg.cosa.estado === 'rentada' && !(await como(equipo(A), () => AC.decidirRepNeg(qp2, 'ocultar', 'x bien', 'otra'))).ok && (await como(equipo(A), () => AC.decidirRepNeg(qp2, 'ya_no', 'Rentada'))).ok, 'una propiedad ya rentada: igual');
  // Carrera: reportar mientras se decide. Nunca queda un reporte abierto sin su caso, ni un caso abierto sin reportes.
  let sueltos = 0;
  for (let i = 0; i < 6; i++) {
    const id = L[i], a = (await casos('business', id))[0]?.id; if (!a) { const r = await rep(V[3], 'business', id); if (!r.ok) sueltos += 100; }
    const cid = a ?? (await casos('business', id))[0].id;
    await Promise.all([como(equipo(A), () => AC.decidirRepNeg(cid, i % 2 ? 'ocultar' : 'mantener', 'Carrera', 'otra')), rep(V[4], 'business', id), rep(V[5], 'business', id)]);
    if ((await reps('business', id) > 0) !== ((await casos('business', id)).length === 1) || (await casos('business', id, 'decided')).length !== 1) sueltos++;
  }
  ok(sueltos === 0, `reportar mientras se decide (6 veces): cada reporte abierto tiene su caso (${sueltos} mal)`);
  // Lo de esta corrida no queda a la vista.
  await q(`update businesses set status = 'hidden' where id like $1`, [`rep-${RUN}-%`]);
  console.log(`\n${bien} bien · ${mal} mal`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.error('✗ se cayó:', e.stack); process.exit(1); });
