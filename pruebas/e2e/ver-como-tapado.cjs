// 23 dic (S-73, datos personales) · «Ver como» y los mensajes, con cada papel del equipo y las funciones REALES del servidor:
//   1. verComo (la acción que llama la pantalla) con cada papel de la matriz: cuántos hay, con quién y la fecha; ningún texto en la respuesta; cada parte sale o queda
//      en la cuenta según role_permissions; queda en la auditoría; Ciudad, solo gente de su ciudad; sin usr:ver o sin motivo, nada.
//   2. Una parte nueva sin entrada en la lista (o de otra tabla) sale tapada: solo cuántos hay. Lo de una cuenta fusionada sigue la misma regla.
//   3. El panel del negocio en la vista del equipo: la lista y la conversación sin el texto; el dueño lo ve como siempre.
//   4. Los caminos con caso: la conversación reportada, la de vecinos y la de El Compa, sin su caso abierto no dan texto; con él sí, y dejan rastro.
//   6. El archivo por Soporte exige el caso abierto de esa persona y le llega a ella. 7. El registro de Notificaciones, sin textos y el teléfono tapado.
//   8. Una ayuda deja su rastro al abrirse; resuelta, el resumen hasta que se reabre con motivo.
//   5. La exportación que pide la propia persona sigue trayendo sus mensajes.
//   9. Las ayudas y los datos de una operación, en la vista del equipo. 10. Las listas: teléfono tapado y búsqueda con el número completo. 11. Un caso de Soporte resuelto.
//   12. El límite del archivo, el de la persona y el del equipo por separado. 13. La auditoría, sin lo que escribió alguien de fuera del equipo.
// Precondiciones: las migraciones 0805 y 0815 (negocio_delicado, conversacion_reservada, hilo_reservado: S-36); la base sembrada (pruebas/servir/base.sh) y DATABASE_URL; sin servidor web. Todo en UNA transacción que se deshace.
// Uso: node pruebas/e2e/ver-como-tapado.cjs
const ENT = require('../lib/entorno.cjs');
const path = require('path'), { randomBytes } = require('crypto');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { Client } = require(path.join(ENT.RAIZ, 'apps/web/node_modules/pg'));
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
process.env.TOLATINO_ENTORNO = process.env.TOLATINO_ENTORNO || 'pruebas';
let fallas = 0, checks = 0;
const ok = (c, m, d) => { checks++; if (c) console.log(`  ✓ ${m}`); else { fallas++; console.log(`  ✗ ${m}${d === undefined ? '' : ' → ' + JSON.stringify(d).slice(0, 400)}`); } };
const letras = (n) => [...randomBytes(n)].map((b) => 'bcdfgmnprstl'[b % 12]).join('');
const MARCA = `zq${letras(8)}`; // va en todo lo que la persona escribió: si sale en una respuesta, salió texto

(async () => {
  const C = new Client({ connectionString: ENT.DBURL }); await C.connect();
  let n = 0, cola = Promise.resolve();
  const q = (t, p) => { const r = cola.then(async () => { const s = `v_${++n}`; await C.query(`savepoint ${s}`); try { const x = await C.query(t, p); await C.query(`release savepoint ${s}`); return x; } catch (e) { await C.query(`rollback to savepoint ${s}`); throw e; } }); cola = r.catch(() => {}); return r; };
  const v1 = async (t, p) => (await q(t, p)).rows[0];
  const conexion = () => { let s = null; return { release() {}, query: async (t, p) => { const w = typeof t === 'string' ? t.trim().toLowerCase() : '';
    if (w === 'begin') { s = `tx_${++n}`; await cola; return C.query(`savepoint ${s}`); }
    if (w === 'commit') { await cola; s = null; return { rows: [] }; } // el savepoint se queda: soltarlo soltaría también los de las que corren a la vez
    if (w === 'rollback') { await cola; return s ? C.query(`rollback to savepoint ${s}`) : { rows: [] }; }
    return q(t, p); } }; };
  const tx = async (f) => { const c = conexion(); await c.query('begin'); try { const r = await f(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const D = { db: () => ({ query: q, connect: async () => conexion() }), tx, txAuditada: async (al, f) => tx(async (c) => { const r = await f(c); if (r?.ok && al) await al(c, r); return r; }) };
  const SES = { staff: null, solo: false };
  const auditar = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
    [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
  const nada = async () => undefined;
  const STUBS = { 'apps/web/lib/db.ts': D, 'apps/web/lib/compa/ayuda-indice.ts': {}, 'apps/web/lib/admin.ts': { staff: async () => SES.staff, auditar, requerir: async () => SES.staff }, 'apps/web/lib/idioma.ts': { idioma: async () => 'es' },
    'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : nada) }), 'apps/web/lib/vista-equipo.ts': { soloLectura: () => SES.solo, marcarSoloLectura() {} },
    'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true, consumirCodigo: async () => 'ok', yo: async () => null, ipCliente: async () => null },
    'next/cache': { revalidatePath() {}, revalidateTag() {} }, 'next/headers': { cookies: async () => ({ get: () => undefined }), headers: async () => new Map() } };
  const L = (f, mas = {}) => cargarApp(`apps/web/${f}`, { ...STUBS, ...mas });
  try {
    await C.query('begin');
    const AC = L('lib/acceso-db.ts'), sistema = (t, p) => tx(async (c) => { await AC.ponerAcceso(c, { sistema: 'prueba' }); return (await c.query(t, p)).rows[0]; });
    const tel = require('../lib/telefono-libre.cjs').telNuevo;
    const persona = async (nom, ciudad = 'hzl') => (await v1(`insert into users (phone, first_name, last_name, home_city_id, phone_verified_at, is_test) values ($1, $2, 'Tapada', $3, now(), true) returning id::text`, [await tel(v1), nom, ciudad])).id;
    const ana = await persona('Ana'), beto = await persona('Beto'), dueno = await persona('Duena');
    const NEG = `vct-${letras(8)}`;
    await q(`insert into businesses (id, city_id, category_id, name, owner_user_id, status) values ($1, 'hzl', 'NEG-FOOD', 'Fonda Vecina', $2, 'hidden')`, [NEG, dueno]);
    // Lo que Ana escribió, en cada lugar, con la marca.
    const H = (await sistema(`insert into chat_threads (user_id, business_id, city_id, last_from, last_text, biz_unread) values ($1, $2, 'hzl', 'user', $3, 1) returning id::text`, [ana, NEG, `hola ${MARCA}`])).id;
    await sistema(`insert into chat_messages (thread_id, sender, sender_user_id, body) values ($1, 'user', $2, $3) returning id`, [H, ana, `hola ${MARCA}`]);
    const [a, b] = [ana, beto].sort();
    await q(`insert into follows (follower_user_id, target_kind, target_id) values ($1, 'user', $2)`, [beto, ana]); // entre vecinos se le escribe a quien te sigue
    const DM = (await sistema(`insert into dm_threads (a_user_id, b_user_id, city_id, started_by, last_at, last_text) values ($1, $2, 'hzl', $3, now(), $4) returning id::text`, [a, b, ana, `vecino ${MARCA}`])).id;
    await sistema(`insert into dm_messages (thread_id, sender_user_id, city_id, body) values ($1, $2, 'hzl', $3) returning id`, [DM, ana, `vecino ${MARCA}`]);
    const CP = await sistema(`insert into compa_conversations (number, use, channel, surface, user_id, city_id, lang) values ('CP-' || nextval('compa_conversation_seq'), 'neighbor', 'app', 'support_page', $1, 'hzl', 'es') returning id::text, number`, [ana]);
    await sistema(`insert into compa_messages (conversation_id, city_id, sender, user_id, text) values ($1, 'hzl', 'user', $2, $3) returning id`, [CP.id, ana, `compa ${MARCA}`]);
    await sistema(`insert into user_addresses (user_id, label, street, zip, city_id, instructions) values ($1, 'casa', $2, '18201', 'hzl', $2) returning id`, [ana, `100 ${MARCA} St`]);
    await sistema(`insert into search_logs (city_id, user_id, query, results) values ('hzl', $1, $2, 0) returning id`, [ana, `dolor ${MARCA}`]);
    await sistema(`insert into sanctions (target_kind, target_id, city_id, kind, reason, by_staff) values ('user', $1, 'hzl', 'adv', $2, $3) returning id`, [ana, `motivo ${MARCA}`, dueno]);

    await sistema(`insert into user_insurances (user_id, kind) values ($1, 'none') returning id`, [ana]);
    // Un consultorio: su cita, con servicio y motivo, y su conversación.
    const DOC = `vcd-${letras(8)}`;
    await q(`insert into businesses (id, city_id, category_id, name, owner_user_id, status) values ($1, 'hzl', 'NEG-SALUD', $3, $2, 'hidden')`, [DOC, dueno, `Consultorio ${MARCA}`]);
    await q(`insert into operations (number, kind, city_id, business_id, user_id, status, details, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'appointment', 'hzl', $2, $3, 'done', $4::jsonb, 1000, 1000, 'none', gen_random_uuid())`,
      [`C-${letras(6).toUpperCase()}`, DOC, ana, JSON.stringify({ rubro: 'salud', svc: { es: `Consulta ${MARCA}`, en: `Visit ${MARCA}` }, motivo: MARCA })]);
    await sistema(`insert into chat_threads (user_id, business_id, city_id, last_from, last_text, biz_unread) values ($1, $2, 'hzl', 'user', $3, 1) returning id`, [ana, DOC, MARCA]);

    const permisos = (await q(`select role, section || ':' || action as p from role_permissions where allowed`)).rows, roles = (await q(`select key from staff_roles order by sort`)).rows.map((r) => r.key);
    const equipo = async (role, cities = []) => { const set = new Set(permisos.filter((x) => x.role === role).map((x) => x.p)); return { id: await persona(`Equipo ${role}`), role, roleName: role, cities, ciudadesRol: cities, ciudadVista: null, colas: ['chat', 'apel', 'medios'], puede: (s, x) => set.has(`${s}:${x}`) }; };
    const LISTA = require(path.join(ENT.RAIZ, 'apps/web/lib/ver-como.json')), AU = L('app/admin/acciones-usuarios.ts');

    console.log('1 · verComo con cada papel');
    for (const rol of roles) {
      const s = SES.staff = await equipo(rol, rol === 'ciudad' ? ['hzl'] : []);
      const r = await AU.verComo(ana, 'Revisar un reclamo de la persona');
      if (!s.puede('usr', 'ver')) { ok(!r.ok && !r.partes, `${rol}: sin usr:ver, nada`); continue; }
      const T = JSON.stringify(r), P = Object.fromEntries((r.partes ?? []).map((p) => [p.k, p]));
      ok(r.ok && Object.keys(P).length >= 7, `${rol}: ve las partes`, r);
      ok(!T.includes(MARCA), `${rol}: ningún texto de la persona en la respuesta`, T.slice(Math.max(0, T.indexOf(MARCA) - 150)));
      ok(!P.seguros && (!s.puede('tx', 'ver') || P.pedidos_citas_y_reservas?.filas.every((f) => Object.keys(f).every((k) => ['number', 'kind', 'status', 'sent_at'].includes(k)))), `${rol}: las citas sin servicio ni consultorio, y «Mis seguros» no sale`);
      const mal = (r.partes ?? []).filter((p) => { const e = LISTA[p.k], deja = !!e && (e.pide ?? 'usr:ver').split('|').some((x) => s.puede(...x.split(':'))); const cols = new Set([...(e?.ve ?? []), 'con']);
        return deja ? p.tapada !== null || p.filas.some((f) => Object.keys(f).some((k) => !cols.has(k))) : p.tapada === null || p.filas.length > 0; });
      ok(!mal.length && (r.partes ?? []).every((p) => p.n > 0), `${rol}: cada parte según la matriz, y siempre cuántos hay`, mal);
      const chat = P.conversaciones_con_negocios, dm = P.mensajes_con_vecinos;
      if (s.puede('conf', 'ver') || s.puede('sop', 'ver')) ok(chat?.n === 2 && chat.filas.some((f) => f.con === 'Fonda Vecina') && !!chat.filas[0].last_at && /^Beto/.test(dm?.filas[0]?.con ?? '') && !!dm.filas[0].created_at, `${rol}: con quién y la fecha`, { chat, dm });
      else ok(chat?.tapada === 'rol' && chat.n === 2 && dm?.tapada === 'rol', `${rol}: de las conversaciones, solo cuántas`, { chat, dm });
      ok((await v1(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'usuario.ver_como' and target_id = $2`, [s.id, ana])).n === 1, `${rol}: queda en la auditoría`);
    }
    SES.staff = await equipo('ciudad', ['alw']);
    { const r = await AU.verComo(ana, 'Otra ciudad'); ok(!r.ok && !r.partes, 'Ciudad de Allentown: una persona de Hazleton no existe para ella', r); }
    SES.staff = await equipo('admin');
    { const r = await AU.verComo(ana, ' '); ok(!r.ok && !r.partes, 'sin motivo, nada'); }

    console.log('2 · Una parte nueva sin entrada sale tapada');
    {
      const consulta = (nombre, tabla) => ({ nombre, tabla, sql: 'select * from chat_messages where sender_user_id = $1::uuid order by id', args: [ana], fuera: new Set() });
      const ver = (VC, cs) => tx(async (c) => { await AC.ponerAcceso(c, { equipo: SES.staff.id }); return VC.vistaPrevia(L('lib/datos/exportar.ts').paraElEquipo(cs), c, SES.staff); });
      const VC = L('lib/ver-como.ts');
      for (const [m, cs] of [['una parte que no está en la lista', consulta('parte_nueva', 'chat_messages')], ['una parte conocida que ahora es de otra tabla', consulta('sesiones', 'chat_messages')], ['una parte sin tabla', consulta('avisos', undefined)]]) {
        const [p] = await ver(VC, [cs]); ok(p?.tapada === 'privado' && p.n === 1 && p.filas.length === 0 && !JSON.stringify(p).includes(MARCA), `${m}: solo cuántos hay, también para Admin`, p);
      }
      const [f] = await ver(VC, [consulta('cuenta-fusionada-1/mensajes_con_negocios', 'chat_messages')]); ok(f?.tapada === null && f.filas[0]?.con === 'Fonda Vecina' && !JSON.stringify(f).includes(MARCA), 'lo de una cuenta fusionada: la misma regla', f);
      const vacia = await ver(L('lib/ver-como.ts', { 'apps/web/lib/ver-como.json': {} }), [consulta('mensajes_con_negocios', 'chat_messages')]); ok(vacia[0]?.tapada === 'privado', 'con la lista vacía, todo tapado', vacia);
    }

    console.log('3 · El panel del negocio, en la vista del equipo');
    {
      const M = L('lib/mensajes.ts'); SES.solo = true;
      const l = await M.hilosNegocio(NEG), d = await M.conversacionNegocio(NEG, H, SES.staff.id);
      ok(l.hilos.length === 1 && /^Ana/.test(l.hilos[0].quien) && !!l.hilos[0].at && !JSON.stringify(l).includes(MARCA), 'la lista: con quién y la fecha, sin el texto', l);
      ok(d?.tapada?.n === 1 && !!d.tapada.hasta && d.msjs.length === 0 && !JSON.stringify(d).includes(MARCA), 'la conversación: cuántos y la fecha, sin el texto', d);
      SES.solo = false;
      ok(JSON.stringify(await M.hilosNegocio(NEG)).includes(MARCA) && JSON.stringify(await M.conversacionNegocio(NEG, H, dueno)).includes(MARCA), 'control: el dueño la ve como siempre');
    }

    console.log('4 · Con caso abierto se lee y deja rastro; sin él, no');
    {
      const s = SES.staff, CO = L('lib/admin-colas.ts'), K = L('lib/compa/admin-compa.ts'), DMS = L('lib/admin-dm.ts');
      const rastro = async (kind, id) => (await v1(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'mensajes.leer' and target_kind = $2 and target_id = $3`, [s.id, kind, id])).n;
      const Q = (await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('chat', 'chat_thread', $1, $2, 'hzl') returning id::text`, [H, NEG])).id;
      ok(!JSON.stringify(await CO.caso(s, Q)).includes(MARCA) && await rastro('chat_thread', H) === 0, 'cliente y negocio, sin un reporte abierto: sin el texto y sin lectura');
      await q(`insert into content_reports (target_kind, target_id, business_id, city_id, reporter_user_id, by_business, reason) values ('chat', $1, $2, 'hzl', $3, false, 'otro')`, [H, NEG, ana]);
      ok(JSON.stringify(await CO.caso(s, Q)).includes(MARCA) && await rastro('chat_thread', H) === 1, 'con el reporte abierto: se lee y queda en la auditoría');
      await CO.caso(s, Q); ok(await rastro('chat_thread', H) === 1, 'volver a pintarla no repite el rastro');
      ok(await DMS.dmReportado(s.id, DM) === null && await rastro('dm_thread', DM) === 0, 'entre vecinos, sin reporte: nada');
      await q(`insert into queue_items (queue, subject_kind, subject_id, city_id) values ('chat', 'dm_thread', $1, 'hzl')`, [DM]);
      await q(`insert into content_reports (target_kind, target_id, city_id, reporter_user_id, by_business, reason) values ('dm', $1, 'hzl', $2, false, 'otro')`, [DM, beto]);
      ok(JSON.stringify(await DMS.dmReportado(s.id, DM)).includes(MARCA) && await rastro('dm_thread', DM) === 1, 'entre vecinos, reportada: se lee y queda en la auditoría');
      const f0 = await K.fichaConversacion(s, CP.number); ok(f0?.conCaso === false && f0.nMsjs === 1 && f0.msjs.length === 0 && !JSON.stringify(f0).includes(MARCA), 'El Compa, sin caso: cuántos mensajes, sin el hilo', f0);
      const TK = (await sistema(`insert into support_cases (number, user_id, city_id, topic, origin, sla_due_at, compa_conversation_id) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1, 'hzl', 'tecnico', 'compa', now() + interval '1 day', $2) returning id::text, number`, [ana, CP.id]));
      ok(JSON.stringify(await K.fichaConversacion(s, CP.number)).includes(MARCA) && (await v1(`select count(*)::int as n from compa_reads where conversation_id = $1 and staff_id = $2`, [CP.id, s.id])).n === 2, 'El Compa, con su caso de Soporte abierto: el hilo, y cada apertura anotada');
      ok(!!(await L('lib/soporte-equipo.ts').casoEquipo(s, TK.number)) && await rastro('support_thread', TK.number) === 1, 'abrir el caso de Soporte queda en la auditoría');
      await sistema(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now() where id = $1 returning id`, [TK.id]);
      ok(!JSON.stringify(await K.fichaConversacion(s, CP.number)).includes(MARCA), 'cerrado el caso, el hilo de El Compa deja de verse');
    }

    console.log('5 · La exportación de la propia persona no cambia');
    {
      const X = L('lib/datos/exportar.ts'), v = await tx(async (c) => { await AC.ponerAcceso(c, { sistema: 'exportar' }); return X.vistaPrevia(await X.datosDeCuenta(ana, c), c, 50); });
      const de = (k) => JSON.stringify(v.find((p) => p.k === k) ?? null);
      ok(['mensajes_con_negocios', 'mensajes_con_vecinos', 'el_compa_mensajes', 'direcciones'].every((k) => de(k).includes(MARCA)), 'su archivo trae sus mensajes y sus direcciones, enteros');
    }

    console.log('6 · El archivo por Soporte');
    {
      const pide = (k) => AU.exportarDatos(ana, 'Lo pidió por Soporte', k), n = async () => (await v1(`select count(*)::int as n from data_exports where user_id = $1`, [ana])).n;
      const tk = async (u, tema, estado = 'new') => (await sistema(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at, resolved_at, resolved_by) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1, 'hzl', $2, $3, now() + interval '1 day', case when $3 = 'resolved' then now() end, case when $3 = 'resolved' then 'staff' end) returning number`, [u, tema, estado])).number;
      for (const [m, k] of [['sin caso', ''], ['con el de otra persona', await tk(beto, 'cuenta')], ['con uno cerrado', await tk(ana, 'cuenta', 'resolved')], ['con uno que no es de su cuenta', await tk(ana, 'pedido')]]) { const r = await pide(k); ok(!r.ok && await n() === 0, `${m}: no`, r); }
      const k = await tk(ana, 'cuenta'), r = await pide(k), e = await v1(`select status, requested_by from data_exports where user_id = $1`, [ana]);
      ok(r.ok && !('enlace' in r) && e?.status === 'pendiente' && e.requested_by === null, 'con el suyo: queda pedido para ella, sin enlace para el equipo', { r, e });
      ok((await v1(`select after->>'caso' as k from audit_entries where action = 'usuario.exportar' and target_id = $1`, [ana]))?.k === k, 'con su caso en la auditoría');
      ok(!(await pide(k)).ok, 'uno a la vez');
    }

    console.log('7 · El registro de Notificaciones');
    {
      const sin = await persona(null); await q(`update users set last_name = null where id = $1`, [sin]);
      const f = (await v1(`select phone from users where id = $1`, [sin])).phone;
      await q(`insert into notifications (user_id, tpl, title, body, city_id) values ($1, (select key from notif_templates order by key limit 1), $2, $2, 'hzl')`, [sin, MARCA]);
      const d = await L('lib/admin-notif.ts').datosNotif(SES.staff, 'log', null), x = d.envios.find((y) => y.uid === sin);
      ok(!!x && !!x.tpl && !!x.at && !JSON.stringify(d.envios).includes(MARCA), 'tipo, hora y si salió; nunca el texto', x);
      ok(x?.quien === `•••• ${f.slice(-2)}` && !JSON.stringify(d.envios).includes(f), 'sin nombre: el teléfono tapado', x);
    }

    console.log('8 · Una ayuda');
    {
      // La base pide que quien abre sea del equipo y pueda actuar en el caso (1262).
      await q(`insert into staff_members (user_id, role, cities, status, added_by) values ($1::uuid, 'admin', '{}', 'active', $1::uuid) on conflict do nothing`, [SES.staff.id]);
      const s = SES.staff = { ...SES.staff, colas: ['sop'] }, CO = L('lib/admin-colas.ts'), VI = L('lib/sistema/vidrio.ts');
      const op = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'order', 'hzl', $2, $3, 'done', 1000, 1000, 'none', gen_random_uuid()) returning id::text`, [String(900000 + Math.floor(Math.random() * 99999)), NEG, ana])).id;
      const h = (await sistema(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status, escalated_at, escalated_by) values ('H-' || nextval('help_request_number_seq'), $1, $2, 'hzl', $3, 'frio', 'avisar', $4, 'escalated', now(), 'user') returning id::text`, [op, NEG, ana, `nota ${MARCA}`])).id;
      await q(`delete from queue_items where queue = 'sop' and subject_id = $1`, [h]);
      const Q = (await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h, NEG])).id;
      const a1 = await CO.caso(s, Q); ok(a1?.ayuda?.body === `nota ${MARCA}` && !a1.ayuda.tapada && (await v1(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'mensajes.leer' and target_kind = 'help_request' and target_id = $2`, [s.id, h])).n === 1, 'abierta: se lee y deja rastro', a1?.ayuda);
      await sistema(`update help_requests set status = 'resolved', resolved_at = now(), resolution = 'Se le devolvió', closed_by = 'admin', resolved_by = $2 where id = $1::bigint returning id`, [h, s.id]);
      const a2 = await CO.caso(s, Q); ok(a2?.ayuda?.tapada && a2.ayuda.resolucion === 'Se le devolvió' && !JSON.stringify(a2.ayuda).includes(MARCA) && await VI.ayudaResuelta(h), 'resuelta: el resumen, sin su texto', a2?.ayuda);
      ok(!(await VI.abrirVidrio(s, { ayuda: h }, 'ok')).ok, 'reabrir pide un motivo de verdad');
      ok((await VI.abrirVidrio(s, { ayuda: h }, 'La clienta volvió a escribir')).ok && JSON.stringify((await CO.caso(s, Q)).ayuda).includes(MARCA), 'reabierta con motivo: se lee');
      ok((await CO.caso({ ...s, id: beto }, Q)).ayuda.tapada, 'solo para quien dio el motivo');

      console.log('9 · Las ayudas y las operaciones, en la vista del equipo');
      const AY = L('lib/ayuda.ts'), ACI = L('lib/ayuda-cita.ts'), num = (await v1(`select number from operations where id = $1`, [op])).number;
      const cita = `C-${70000000 + Math.floor(Math.random() * 9999999)}`, opC = (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key) values ($1, 'appointment', 'hzl', $2, $3, 'done', 1000, 1000, 'none', gen_random_uuid()) returning id::text`, [cita, NEG, ana])).id;
      await sistema(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, body, status) values ('H-' || nextval('help_request_number_seq'), $1, $2, 'hzl', $3, 'otro', 'avisar', $4, 'open') returning id`, [opC, NEG, ana, `cita ${MARCA}`]);
      SES.solo = true;
      const e1 = await AY.ayudaPanel(NEG, num), e2 = await ACI.ayudaCitaPanel(NEG, cita), e3 = await AY.ayudasNegocio(NEG);
      ok(!!e1 && !!e2 && !JSON.stringify([e1, e2, e3]).includes(MARCA) && e1.reason === 'frio', 'pedido y cita: el motivo elegido y en qué va, sin el texto', [e1, e2]);
      SES.solo = false;
      ok(JSON.stringify(await AY.ayudaPanel(NEG, num)).includes(MARCA) && JSON.stringify(await ACI.ayudaCitaPanel(NEG, cita)).includes(MARCA), 'control: el dueño las lee');
      const VEQ = cargarApp('apps/web/lib/vista-equipo.ts', {}), r = VEQ.sinTextoDePersonas({ num: '1', nota: MARCA, total: 5, lineas: [{ n: 'Plato', nota: MARCA }], fotos: [MARCA], resp: [{ q: 'x', a: MARCA }], cliente: { phone: '+15705550142' }, motivo: MARCA });
      ok(!JSON.stringify(r).includes(MARCA) && r.num === '1' && r.total === 5 && r.lineas[0].n === 'Plato' && r.cliente.phone === '•••• 42', 'el filtro de la página: sin textos, lo demás igual', r);
    }

    console.log('10 · Las listas del equipo');
    {
      const f = (await v1(`select phone from users where id = $1`, [ana])).phone, s = SES.staff, AUS = L('lib/admin-usuarios.ts'), BU = L('lib/admin-buscar.ts');
      const base = { quien: [], est: [], mas: [], rk: null, orden: 'new', pag: 1 }, li = async (x) => JSON.stringify(await AUS.listaUsuarios(s, { ...base, q: x }));
      const l = await li(f.slice(2)), g = JSON.stringify((await BU.buscarTodo(s, f.slice(2))).usuarios);
      ok(l.includes(ana) && g.includes(ana) && !l.includes(f) && !g.includes(f) && l.includes(`•••• ${f.slice(-2)}`), 'con el número completo sale, con los últimos 2', { l: l.slice(0, 200), g });
      ok(!(await li(f.slice(-7))).includes(ana) && !JSON.stringify((await BU.buscarTodo(s, f.slice(-7))).usuarios).includes(ana), 'con un pedazo del número, no');
    }

    console.log('11 · Un caso de Soporte resuelto');
    {
      const s = SES.staff, SO = L('lib/soporte-equipo.ts');
      const k = await sistema(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1, 'hzl', 'tecnico', 'new', now() + interval '1 day') returning id::text, number`, [ana]);
      await sistema(`insert into support_messages (case_id, city_id, sender, user_id, body) values ($1, 'hzl', 'user', $2, $3) returning id`, [k.id, ana, `soporte ${MARCA}`]);
      const abiertas = await SO.listaSoporte(s, { tab: 'open', q: k.number }), suyos = await SO.casosDe(s, { userId: ana });
      ok(abiertas.filas.some((x) => x.num === k.number) && suyos.some((x) => x.num === k.number) && !JSON.stringify([abiertas, suyos]).includes(MARCA), 'las listas: tema y número, sin el texto');
      ok(JSON.stringify(await SO.casoEquipo(s, k.number)).includes(MARCA), 'abierto: se lee');
      ok(!(await SO.releer(s, k.number, 'La persona escribió de nuevo')).ok, 'abierto no hace falta motivo');
      await sistema(`update support_cases set status = 'resolved', resolved_by = 'staff', resolved_at = now() where id = $1 returning id`, [k.id]);
      const c1 = await SO.casoEquipo(s, k.number); ok(c1?.tapado === true && !JSON.stringify(c1).includes(MARCA), 'resuelto: el resumen, sin el hilo', c1?.msjs);
      ok(!(await SO.releer(s, k.number, 'ok')).ok, 'releer pide un motivo de verdad');
      const r = await SO.releer(s, k.number, 'La persona escribió de nuevo'), c2 = await SO.casoEquipo(s, k.number);
      ok(r.ok && c2?.tapado === false && JSON.stringify(c2).includes(MARCA) && c2.status === 'resolved', 'con motivo: se lee y sigue resuelto', r);
      ok((await SO.casoEquipo({ ...s, id: beto }, k.number))?.tapado === true, 'solo para quien dio el motivo');
    }

    console.log('12 · El límite del archivo');
    {
      const X = L('lib/datos/exportar.ts'), P = L('lib/datos/pedido-equipo.ts'), caro = await persona('Caro'), yo = { id: caro, phone: 'x' };
      const k = (await sistema(`insert into support_cases (number, user_id, city_id, topic, status, sla_due_at) values ('TK-' || (90000000 + floor(random() * 9999999))::bigint, $1, 'hzl', 'cuenta', 'new', now() + interval '1 day') returning number`, [caro])).number;
      const equipoPide = () => tx(async (c) => { await AC.ponerAcceso(c, { equipo: SES.staff.id }); return P.pedirParaLaPersona(c, { persona: caro, caso: k }); });
      // Todo corre en una transacción (la misma hora): cada pedido se da por bajado y se lleva atrás, con su cambio de cuenta, antes del siguiente.
      const atras = async (d) => { await q(`set local session_replication_role = replica`); await q(`update data_exports set status = 'bajado', downloaded_at = now(), requested_at = requested_at - make_interval(hours => $2::int) where user_id = $1`, [caro, d]); await q(`update account_changes set at = at - make_interval(hours => $2::int) where user_id = $1 and kind = 'export'`, [caro, d]); await q(`set local session_replication_role = origin`); };
      ok((await equipoPide()).ok, 'el equipo lo pide'); await atras(24);
      ok((await X.misArchivos(caro, null))[0]?.otro === null, 'a la persona no le corre el plazo');
      const e = await equipoPide(); ok(!e.ok && /hace poco/.test(e.msg?.es ?? JSON.stringify(e)), 'el equipo, otra vez al día siguiente: no', e);
      ok((await X.pedirArchivo(yo, '123456', null)).ok, 'la persona sí puede pedir el suyo'); await atras(1);
      ok(!(await X.pedirArchivo(yo, '123456', null)).ok && !!(await X.misArchivos(caro, null))[0]?.otro, 'y el suyo sí le cuenta a ella');
      await atras(24 * 8); ok((await equipoPide()).ok, 'pasado el plazo, el equipo puede de nuevo');
    }

    console.log('13 · La auditoría');
    {
      const A = L('lib/auditoria-texto.ts'), x = { before: null, after: { estado: 'x', texto: MARCA, d: [{ nota: MARCA }] }, reason: MARCA };
      const u = A.sinLoEscrito('user', x); ok(!JSON.stringify(u).includes(MARCA) && u.after.estado === 'x', 'lo de un negocio o una persona: qué cambió, sin su texto', u);
      ok(A.sinLoEscrito('staff', x).reason === MARCA, 'el motivo del equipo se queda');
    }

    console.log('14 · Una ayuda de Salud abierta (S-73) y la nota para el negocio (S-93)');
    {
      const s = SES.staff = { ...SES.staff, colas: ['sop'], cities: [], puede: () => true }, CO = L('lib/admin-colas.ts'), VI = L('lib/sistema/vidrio.ts'), N = L('lib/nota-negocio.ts');
      const num = () => String(900000 + Math.floor(Math.random() * 99999));
      const pedido = async (neg, nota, kind = 'order', details = {}) => { const x = `${kind === 'appointment' ? 'C-' : ''}${num()}`; return { num: x, id: (await v1(`insert into operations (number, kind, city_id, business_id, user_id, status, subtotal_cents, total_cents, pay_mode, client_key, customer_note, details, scheduled_at, duration_min) values ($1, $4, 'hzl', $2, $3, 'done', 1000, 1000, 'none', gen_random_uuid(), $5, $6, now() - interval '1 day', 30) returning id::text`, [x, neg, ana, kind, nota, details])).id }; };
      const cita = await pedido(DOC, null, 'appointment', { rubro: 'salud', svc: { es: `Servicio ${MARCA}`, en: 'x' } });
      const h = (await sistema(`insert into help_requests (number, operation_id, business_id, city_id, user_id, reason, wants, amount_cents, body, status, escalated_at, escalated_by) values ('H-' || nextval('help_request_number_seq'), $1, $2, 'hzl', $3, 'cobro', 'devolver', 7700, $4, 'escalated', now(), 'user') returning id::text`, [cita.id, DOC, ana, `nota ${MARCA}`])).id;
      await q(`delete from queue_items where queue = 'sop' and subject_id = $1`, [h]);
      const Q = (await v1(`insert into queue_items (queue, subject_kind, subject_id, business_id, city_id) values ('sop', 'help_request', $1, $2, 'hzl') returning id::text`, [h, DOC])).id;
      const a1 = await CO.caso(s, Q); ok(a1?.reservado?.clase === 'help_request' && !a1.ayuda && !a1.negocio && !/7700|"cobro"/.test(JSON.stringify(a1)) && !JSON.stringify(a1).includes(MARCA), 'abierta y de Salud: ni qué pasó, ni lo escrito, ni el servicio, ni el importe', a1);
      ok((await VI.abrirVidrio(s, { ayuda: h }, 'Revisar la factura del paciente')).ok, 'se abre con el motivo');
      const a2 = (await CO.caso(s, Q)).ayuda; ok(!a2.tapada && a2.reason === 'cobro' && a2.body === `nota ${MARCA}` && a2.svc === null && a2.amount === 7700, 'con motivo: qué pasó y lo escrito', a2);
      { const o = await CO.caso({ ...s, id: beto }, Q); ok(!!o?.reservado && !o.ayuda, 'solo para quien lo dio'); }

      const con = await pedido(NEG, `sin cebolla ${MARCA}`), sin2 = await pedido(NEG, null), doc = await pedido(DOC, `me duele ${MARCA}`, 'appointment', { rubro: 'salud' });
      const hay = await N.hayNotaParaNegocio(NEG, `ped:${con.num}`); ok(hay && !hay.delicada && !JSON.stringify(hay).includes(MARCA), 'dice que la hay, sin el texto', hay);
      ok(await N.hayNotaParaNegocio(NEG, `ped:${sin2.num}`) === null && await N.hayNotaParaNegocio(DOC, `ped:${con.num}`) === null && await N.hayNotaParaNegocio(NEG, 'item:3') === null, 'sin nota, de otro negocio o de otra cosa: nada');
      const lei = async () => (await v1(`select count(*)::int as n from audit_entries where actor_id = $1 and action = 'nota.negocio.leer'`, [s.id])).n, M = 'El cliente escribió por este pedido';
      ok(!(await N.leerNotaNegocio(s, NEG, `ped:${con.num}`, 'ok')).ok && !(await N.leerNotaNegocio({ ...s, colas: [] }, NEG, `ped:${con.num}`, M)).ok && !(await N.leerNotaNegocio({ ...s, ciudadesRol: ['allentown'] }, NEG, `ped:${con.num}`, M)).ok && !(await N.leerNotaNegocio(s, DOC, `ped:${con.num}`, M)).ok && await lei() === 0, 'sin motivo, sin su papel, de otra ciudad o de otro negocio: no');
      ok((await N.hayNotaParaNegocio(DOC, `cita:${doc.num}`))?.delicada && !(await N.leerNotaNegocio(s, DOC, `cita:${doc.num}`, M)).ok && await lei() === 0, 'la de un consultorio se dice, no se abre');
      const r = await N.leerNotaNegocio(s, NEG, `ped:${con.num}`, M); ok(r.ok && r.nota === `sin cebolla ${MARCA}` && await lei() === 1 && !JSON.stringify((await q(`select after, reason from audit_entries where action = 'nota.negocio.leer' and actor_id = $1`, [s.id])).rows).includes(MARCA), 'con motivo se lee, y el rastro no lleva el texto', r);
    }
  } catch (e) { fallas++; console.log(`  ✗ se cortó: ${e.stack ?? e}`); }
  finally { await C.query('rollback').catch(() => undefined); await C.end(); }
  console.log(`\n${fallas ? '✗' : '✓'} ver-como-tapado: ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})();
