// admin-retirar-y-anular · 23 dic, revisión de pantallas del Super Admin:
//   1 · ADM-20: retirar un cambio sensible que uno mismo pidió, con las acciones REALES (retirarCambio y decidirCambio): cada papel con los permisos de la base, ni el de
//       otra persona ni sin motivo, tomado por alguien también, el caso queda «retirar» con su auditoría y se puede volver a pedir. Carrera retirar/aplicar: gana una.
//   2 · ADM-40: anular una comisión programada (comisionAnular real): papeles, motivo, la que rige no, dos a la vez una sola, la vigente sigue (la base y la app), nada se
//       borra, y a los negocios que recibieron el aviso de la tasa se les dice una vez que ya no cambia (a los demás, nada).
//   3 · Conversión del 360° del negocio (conversionFicha real): quien pidió DESPUÉS de ver; nunca más de 100 %; «Sin datos suficientes» con pocas personas.
//   4 · La hora del Super Admin: «4:53 PM» en los dos idiomas, y ninguna pantalla con otra forma de escribirla.
//   5 · La pantalla: «Retirar mi pedido» (teléfono) y el botón de vuelta en el 360°; «Anular la programada» (escritorio); la conversión sin datos; la hora.
// Uso: node pruebas/e2e/admin-retirar-y-anular.cjs [--solo 1,2,3,4,5]   (de la 1 a la 4 no necesitan el servidor). Al revés: alrevesDeshacerAntesDeQuePase.
const ENT = require('../lib/entorno.cjs');
const { cargar, cargarApp } = require('../lib/ts-servidor.cjs');
const { telefonosLibres } = require('../lib/telefono-libre.cjs');
const crypto = require('crypto'), fs = require('fs'), path = require('path');
if (!ENT.DBURL) { console.error('✗ falta DATABASE_URL (corre pruebas/servir/base.sh o pásala)'); process.exit(1); }
const iSolo = process.argv.indexOf('--solo'), SOLO = iSolo < 0 ? null : String(process.argv[iSolo + 1] ?? '').split(',');
const corre = (k) => !SOLO || SOLO.includes(k);
let fallas = 0, checks = 0;
process.on('beforeExit', () => { console.error(`✗ admin-retirar-y-anular no terminó: se quedó esperando algo después de ${checks} comprobaciones`); process.exit(1); });
const ok = (c, m) => { checks++; if (!c) fallas++; console.log(`  ${c ? '✓' : '✗'} ${m}`); return !!c; };
const RUN = crypto.randomBytes(3).toString('hex');
const D = cargar('apps/web/lib/db.ts'), db = D.db();
const q = async (s, v = []) => (await db.query(s, v)).rows, q1 = async (s, v = []) => (await q(s, v))[0];
const AUDITAR = async (c, a) => c.query(`insert into audit_entries (actor_kind, actor_id, action, target_kind, target_id, city_id, before, after, reason) values ('staff', $1, $2, $3, $4, $5, $6, $7, $8)`,
  [a.actor, a.action, a.targetKind, a.targetId ?? null, a.city ?? null, a.before === undefined ? null : JSON.stringify(a.before), a.after === undefined ? null : JSON.stringify(a.after), a.reason ?? null]);
const avisos = []; let luego = [];
// Cada persona del equipo con su propia copia de las acciones: así dos corren a la vez, cada una con su sesión.
const como = (staff, lang = 'es') => {
  const ses = { staff, lang };
  const stubs = {
    'apps/web/lib/db.ts': D,
    'apps/web/lib/admin.ts': { staff: async () => ses.staff, auditar: AUDITAR, requerir: async () => ses.staff },
    'apps/web/lib/idioma.ts': { idioma: async () => ses.lang },
    'apps/web/lib/avisos.ts': new Proxy({}, { get: (_, n) => (n === 'then' ? undefined : n === 'avisarNegocio' ? async (bz, t, v, o) => { avisos.push({ bz, t, v, o }); return true; } : async () => undefined) }),
    'apps/web/lib/cuenta.ts': { dispositivo: async () => null, normalizarTelefono: (t) => t, mismoOrigen: async () => true },
    'next/cache': { revalidatePath: () => undefined, revalidateTag: () => undefined },
    'next/server': { after: (f) => { luego.push(f()); } },
  };
  return { ses, retirar: cargarApp('apps/web/app/admin/acciones-retirar.ts', stubs), colas: cargarApp('apps/web/app/admin/acciones-colas.ts', stubs), planes: cargarApp('apps/web/app/admin/acciones-planes.ts', stubs), aviso: cargarApp('apps/web/lib/comision-aviso.ts', stubs), conv: cargarApp('apps/web/lib/conversion.ts', stubs), cobros: cargarApp('apps/web/lib/cobros.ts', stubs), dup: cargarApp('apps/web/lib/admin-negocios-dup.ts', stubs), usr: cargarApp('apps/web/lib/admin-usuarios.ts', stubs) };
};
let pila = [];
const persona = async (n) => { if (!pila.length) pila = telefonosLibres('570555', 20); return (await q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), $2, 'Retira', 'hzl', true) returning id::text`, ['+1' + pila.shift(), n])).id; };
const negocio = async (n, cat = 'NEG-FOOD', st = 'active') => { const id = `ra-${RUN}-${n}`; await q(`insert into businesses (id, city_id, category_id, name, status) values ($1, 'hzl', $2, $3, $4)`, [id, cat, `Prueba ${RUN} ${n}`, st]); return id; };

(async () => {
  const P = new Set((await q(`select role || ':' || section || ':' || action as k from role_permissions where allowed`)).map((x) => x.k));
  const roles = (await q(`select key from staff_roles order by sort`)).map((x) => x.key);
  const COLAS = (await q(`select distinct queue from queue_roles`)).map((x) => x.queue);
  const equipo = (id, role = 'admin', x = {}) => ({ id, first_name: 'Equipo', role, roleName: role, cities: [], ciudadesRol: [], ciudadVista: null, colas: COLAS, puede: (s, a) => P.has(`${role}:${s}:${a}`), ...x });
  const ANA = await persona('Ana'), BETO = await persona('Beto');
  const a = como(equipo(ANA)), b = como(equipo(BETO));

  if (corre('1')) {
    console.log('1 · Retirar mi pedido (ADM-20)');
    const N = await negocio('cambio', 'NEG-FOOD', 'hidden');
    const pedir = async (de, x = {}) => {
      const s = await q1(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ($1, $2, $3, 'hzl', $4::jsonb, 'prueba retirar', $5) returning id`, [x.tipo ?? 'changeCategory', x.kind ?? 'business', x.id ?? N, JSON.stringify(x.payload ?? { from: 'NEG-FOOD', to: 'NEG-HOGAR' }), de]);
      const k = await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, business_id) values ('cambio', 'sensitive_change', $1, 'hzl', $2) returning id::text`, [s.id, x.kind === 'user' ? null : N]);
      return { cs: s.id, caso: k.id };
    };
    const est = (p) => q1(`select s.status as st, s.decision_reason as m, s.decided_by::text as por, k.status as k, k.decision as d from sensitive_changes s join queue_items k on k.subject_id = s.id and k.subject_kind = 'sensitive_change' where s.id = $1`, [p.cs]);
    let p = await pedir(ANA);
    let r = await a.retirar.retirarCambio(p.caso, '  ');
    ok(!r.ok && r.mensaje.startsWith('Escribe por qué lo retiras') && (await est(p)).st === 'pending', 'sin motivo no se retira');
    r = await b.retirar.retirarCambio(p.caso, 'no es mío');
    ok(!r.ok && r.mensaje.includes('solo quien lo pidió lo retira') && (await est(p)).st === 'pending', 'el de otra persona no se retira');
    r = await a.colas.decidirCambio(p.caso, true, 'me lo aplico');
    ok(!r.ok && r.mensaje.startsWith('Lo pediste tú') && (await est(p)).st === 'pending', 'quien lo pidió sigue sin poder aplicarlo');
    a.ses.staff = equipo(ANA, 'admin', { cities: ['abe'] });
    r = await a.retirar.retirarCambio(p.caso, 'de otra ciudad');
    ok(!r.ok && (await est(p)).st === 'pending', 'fuera de sus ciudades, no');
    a.ses.staff = null;
    r = await a.retirar.retirarCambio(p.caso, 'sin sesión');
    ok(!r.ok && (await est(p)).st === 'pending', 'sin sesión del equipo, no');
    a.ses.staff = equipo(ANA);
    ok((await b.colas.tomarCaso(p.caso)).ok, 'otra persona lo toma');
    r = await a.retirar.retirarCambio(p.caso, 'puse mal la categoría');
    let e = await est(p);
    ok(r.ok && e.st === 'withdrawn' && e.m === 'puse mal la categoría' && e.por === ANA && e.k === 'decided' && e.d === 'retirar', 'tomado por otra persona, quien lo pidió lo retira: pedido retirado y caso cerrado');
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'cambio.retirar' and target_id = $1 and actor_id = $2 and reason = 'puse mal la categoría'`, [p.cs, ANA])).n === 1, 'queda en la auditoría, una vez');
    r = await a.retirar.retirarCambio(p.caso, 'otra vez'); ok(!r.ok && r.mensaje === 'Este cambio ya se decidió.', 'retirado, no se retira otra vez');
    r = await b.colas.decidirCambio(p.caso, true, 'tarde'); ok(!r.ok && (await q1(`select category_id as c from businesses where id = $1`, [N])).c === 'NEG-FOOD', 'retirado, nadie lo aplica');
    ok(!(await db.query(`update sensitive_changes set status = 'withdrawn', decided_by = $2, decided_at = now(), decision_reason = 'x' where id = $1`, [(p = await pedir(ANA)).cs, BETO]).then(() => true, () => false)), 'se puede volver a pedir, y la base no deja que lo retire otra persona');
    a.ses.lang = 'en'; r = await a.retirar.retirarCambio(p.caso, 'wrong category'); a.ses.lang = 'es';
    ok(r.ok && r.mensaje.startsWith('Withdrawn.'), 'en inglés, el mensaje');
    // Cada papel, con los permisos que tiene en la base.
    const VEC = await persona('Vecina');
    for (const rol of roles) for (const kind of ['business', 'user']) {
      const uno = await pedir(ANA, kind === 'user' ? { kind, tipo: 'deleteUser', id: VEC, payload: {} } : {}), debe = P.has(`${rol}:${kind === 'user' ? 'usr' : 'neg'}:editar`);
      a.ses.staff = equipo(ANA, rol); r = await a.retirar.retirarCambio(uno.caso, 'prueba por papel'); e = await est(uno); a.ses.staff = equipo(ANA);
      ok(r.ok === debe && e.st === (debe ? 'withdrawn' : 'pending'), `papel ${rol}, ${kind === 'user' ? 'una cuenta' : 'un negocio'}: ${debe ? 'lo retira' : 'no'}`);
      if (!debe) await a.retirar.retirarCambio(uno.caso, 'limpieza');
    }
    // B3 · Donde se pidió: el 360° dice a quien lo pidió (o a la cuenta en que terminó) que lo puede retirar; a los demás, no.
    const FUS = await persona('Fusionada'); await q(`update users set merged_into = $2, status = 'merged' where id = $1`, [FUS, ANA]);
    const pn = await pedir(FUS), pu = await pedir(ANA, { kind: 'user', tipo: 'deleteUser', id: VEC, payload: {} });
    const enNeg = async (x) => (await x.dup.cambiosPendientes(x.ses.staff, N)).find((y) => y.caso === pn.caso)?.retira, enUsr = async (x) => (await x.usr.usuario360(x.ses.staff, VEC)).cambiosSensibles.find((y) => y.caso === pu.caso)?.retira;
    ok(await enNeg(a) === true && await enNeg(b) === false, 'el 360° del negocio: lo retira quien lo pidió (también con su cuenta fusionada), nadie más');
    ok(await enUsr(a) === true && await enUsr(b) === false, 'el 360° de la persona: igual');
    a.ses.staff = equipo(ANA, 'lectura'); ok(await enNeg(a) === P.has('lectura:neg:editar') && await enUsr(a) === P.has('lectura:usr:editar'), 'sin permiso de pedirlo, el 360° no lo ofrece'); a.ses.staff = equipo(ANA);
    r = await a.retirar.retirarCambio(pn.caso, 'lo pidió mi otra cuenta'); ok(r.ok && (await est(pn)).st === 'withdrawn' && (await a.dup.cambiosPendientes(a.ses.staff, N)).length === 0, 'lo retira, y el 360° vuelve a ofrecer el botón');
    await a.retirar.retirarCambio(pu.caso, 'limpieza');
    // La carrera: retirar y aplicar a la vez.
    let retira = 0, aplica = 0, mal = 0;
    for (let i = 0; i < 12; i++) {
      const c0 = (await q1(`select category_id as c from businesses where id = $1`, [N])).c, otra = c0 === 'NEG-FOOD' ? 'NEG-HOGAR' : 'NEG-FOOD';
      const uno = await pedir(ANA, { payload: { from: c0, to: otra } }), T = [() => a.retirar.retirarCambio(uno.caso, 'carrera'), () => b.colas.decidirCambio(uno.caso, true, 'carrera')];
      const R = await Promise.all((i % 2 ? T : [...T].reverse()).map((f) => f())), [x, y] = i % 2 ? R : [R[1], R[0]];
      const c1 = (await q1(`select category_id as c from businesses where id = $1`, [N])).c; e = await est(uno);
      if (x.ok === y.ok || (x.ok && (e.st !== 'withdrawn' || c1 !== c0)) || (y.ok && (e.st !== 'applied' || c1 !== otra))) { mal++; console.log('   ', JSON.stringify({ x, y, e, c0, c1 })); }
      if (x.ok) retira++; if (y.ok) aplica++;
    }
    ok(mal === 0 && retira + aplica === 12, `12 carreras retirar/aplicar: siempre gana una sola (retiró ${retira}, aplicó ${aplica})`);
    // Y la contraria, con el caso ya bloqueado: quien espera ve lo que quedó.
    const uno = await pedir(ANA, { payload: { from: 'NEG-FOOD', to: 'NEG-HOGAR' } }), k = await db.connect();
    await k.query('begin'); await k.query(`select 1 from queue_items where id = $1 for update`, [uno.caso]);
    const espera = a.retirar.retirarCambio(uno.caso, 'espera el candado');
    await new Promise((s) => setTimeout(s, 300));
    await k.query(`update sensitive_changes set status = 'rejected', decided_by = $2, decided_at = now(), decision_reason = 'antes' where id = $1`, [uno.cs, BETO]);
    await k.query(`update queue_items set status = 'decided', decision = 'rechazar' where id = $1`, [uno.caso]); await k.query('commit'); k.release();
    r = await espera; ok(!r.ok && r.mensaje === 'Este cambio ya se decidió.' && (await est(uno)).st === 'rejected', 'retirar espera el candado y respeta lo que se decidió antes');
  }

  if (corre('2')) {
    console.log('2 · Anular una comisión programada (ADM-40)');
    const N1 = await negocio('aviso'), N2 = await negocio('sin'), hoy = await q1(`select id::text, rate_bp as bp from fee_rules where kind = 'renta' and effective_from <= now() and voided_at is null order by effective_from desc, fee_rules.id desc limit 1`);
    const programar = async () => { const r = await a.planes.comisionProgramar('renta', '30', `prueba ${RUN}`); if (!r.ok) throw new Error(r.mensaje); await Promise.all(luego); luego = []; return (await q1(`select max(id)::text as id from fee_rules where kind = 'renta' and created_by = $1`, [ANA])).id; };
    const fila = (id) => q1(`select rate_bp as bp, voided_at is not null as anulada, voided_by::text as por, void_reason as m from fee_rules where id = $1`, [id]);
    let id = await programar(), r;
    for (const rol of roles) {
      const debe = P.has(`${rol}:plan:aprobar`); a.ses.staff = equipo(ANA, rol); r = await a.planes.comisionAnular(id, 'prueba por papel'); await Promise.all(luego); luego = []; a.ses.staff = equipo(ANA);
      ok(r.ok === debe && (await fila(id)).anulada === debe, `papel ${rol}: ${debe ? 'la anula' : 'no'}`);
      if (debe) id = await programar();
    }
    r = await a.planes.comisionAnular(id, 'x'); ok(!r.ok && !(await fila(id)).anulada, 'sin motivo no se anula');
    r = await a.planes.comisionAnular(hoy.id, 'la de hoy'); ok(!r.ok && r.mensaje.startsWith('Esa comisión ya rige') && !(await fila(hoy.id)).anulada, 'la que ya rige no se anula');
    ok(!(await db.query(`update fee_rules set voided_at = now(), voided_by = $2, void_reason = 'a mano' where id = $1`, [hoy.id, ANA]).then(() => true, () => false)), 'la base tampoco deja');
    const mano = (sql, v) => db.query(sql, v).then(() => true, () => false);
    ok(!(await mano(`update fee_rules set rate_bp = 1 where id = $1`, [id])) && !(await mano(`update fee_rules set effective_from = now() + interval '2 days' where id = $1`, [id])) && !(await mano(`update fee_rules set effective_from = 'infinity', voided_from = effective_from where id = $1`, [id])), 'la base no deja editar una regla, ni mover su fecha sin anularla');
    ok(!(await mano(`update fee_rules set voided_at = now(), voided_by = $2, void_reason = 'a mano' where id = $1`, [id, ANA])) && !(await mano(`update fee_rules set voided_at = now(), voided_by = $2, void_reason = 'a mano', voided_from = now(), effective_from = 'infinity' where id = $1`, [id, ANA])) && !(await fila(id)).anulada, 'ni anularla sin mover la fecha, o sin guardar la suya');
    // N1 recibió el aviso de la tasa; N2, no.
    await q(`insert into notif_once (key) values ($1)`, [`comision:fee:${id}:${N1}`]);
    avisos.length = 0;
    const [x, y] = await Promise.all([a.planes.comisionAnular(id, 'se programó por error'), b.planes.comisionAnular(id, 'yo también')]); await Promise.all(luego); luego = [];
    const f = await fila(id);
    ok(x.ok !== y.ok && (x.ok ? y : x).mensaje === 'Ese cambio ya estaba anulado.' && f.anulada && f.por === (x.ok ? ANA : BETO), 'dos a la vez: la anula una sola');
    ok(f.bp === 3000 && f.m === (x.ok ? 'se programó por error' : 'yo también'), 'nada se borra: queda la fila con quién y por qué');
    ok((await q1(`select count(*)::int as n from audit_entries where action = 'plan.comision_anular' and after->>'regla' = $1`, [id])).n === 1, 'una sola auditoría');
    await a.aviso.avisarComisionesAnuladas(); await a.aviso.avisarComisionesAnuladas(id);
    const mios = avisos.filter((z) => z.t === 'biz_comision_anulada' && z.o.ref[1] === `anulada:${id}`);
    ok(mios.filter((z) => z.bz === N1).length === 1 && !mios.some((z) => z.bz === N2), 'al que recibió el aviso le llega una vez que ya no cambia (el acto y el barrido); al otro, nada');
    const v = mios.find((z) => z.bz === N1)?.v; ok(v && v.antes === `${(hoy.bp / 100).toLocaleString('en-US')} %` && v.tipo.es === 'rentas' && v.tipo.en === 'rentals' && /^\d{1,2} (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic) \d{4}$/.test(v.fecha.es) && /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) \d{1,2}, \d{4}$/.test(v.fecha.en), 'con el tipo, la fecha y la comisión que sigue');
    const tpl = await q1(`select title, body from notif_templates where key = 'biz_comision_anulada'`);
    ok(tpl && ['es', 'en'].every((l) => tpl.title[l] && ['{negocio}', '{tipo}', '{antes}', '{fecha}'].every((w) => tpl.body[l].includes(w))), 'la plantilla, ES/EN, con sus datos');
    const antes = avisos.length; await a.aviso.avisarCambiosDeComision({ fuente: 'fee', id }); ok(avisos.length === antes, 'una anulada ya no se anuncia');
    // B1 · Vuelta atrás: la versión anterior de la app no conoce voided_at. El día en que iba a regir, su consulta (sin ese filtro) da la de hoy, no la anulada.
    const g = await q1(`select effective_from = 'infinity' as nunca, voided_from is not null and voided_from > now() + interval '29 days' as suya, to_char(voided_from at time zone 'America/New_York', 'DD/MM/YYYY') as era from fee_rules where id = $1`, [id]);
    const [dd, mm, aa] = g.era.split('/'), era = `${Number(dd)} ${'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')[mm - 1]} ${aa}`; // «3 ene 2027»
    ok(g.nunca && g.suya && v?.fecha.es === era, 'anulada: su fecha pasa a nunca, la original queda guardada y es la que dice el aviso');
    ok((await q1(`select rate_bp as bp from fee_rules where kind = 'renta' and effective_from <= now() + interval '400 days' and reason not like 'prueba pantalla%' order by effective_from desc, fee_rules.id desc limit 1`)).bp === hoy.bp, `la versión anterior, pasada la fecha, cobraría ${hoy.bp / 100} %, no 30 %`);
    ok(await a.cobros.comision(db, 'renta', 10000) === hoy.bp, 'la app cobra la de hoy');
    // B2 · A menos de un minuto de su fecha ya no se anula: lo dice la acción y lo exige la base. Con la misma tasa de hoy, para que no cambie nada si llega a regir.
    const ya = (await q1(`insert into fee_rules (kind, rate_bp, fixed_cents, effective_from, created_by, reason) select kind, rate_bp, fixed_cents, clock_timestamp() + interval '50 seconds', $2, 'prueba por regir' from fee_rules where id = $1 returning id::text`, [hoy.id, ANA])).id;
    try {
      r = await a.planes.comisionAnular(ya, 'a punto de regir'); ok(!r.ok && r.mensaje.startsWith('Esa comisión empieza en menos de un minuto') && !(await fila(ya)).anulada, 'a menos de un minuto de regir no se anula, y lo dice');
      const h = await db.query(`update fee_rules set voided_at = now(), voided_by = $2, void_reason = 'a mano', voided_from = effective_from, effective_from = 'infinity' where id = $1`, [ya, ANA]).then(() => null, (x) => x.hint);
      ok(h === 'comision_por_regir', 'la base tampoco deja, con su propia señal');
    } finally { await q(`delete from fee_rules where id = $1`, [ya]); }
    r = await a.planes.comisionProgramar('renta', String(hoy.bp / 100), `prueba ${RUN}: la correcta`); await Promise.all(luego); luego = [];
    ok(r.ok, 'después se programa la correcta');
    await a.planes.comisionAnular((await q1(`select max(id)::text as id from fee_rules where kind = 'renta' and created_by = $1`, [ANA])).id, 'limpieza de la prueba'); await Promise.all(luego); luego = [];
  }

  if (corre('3')) {
    console.log('3 · Conversión de la ficha');
    const N = await negocio('conv'), min = a.conv.MINIMO_CONVERSION, gente = [];
    const ver = (u, dev, hace) => q(`insert into app_events (name, ref, city_id, user_id, device, at, day) values ('ver_ficha', $1, 'hzl', $2, $3, now() - $4::interval, (now() - $4::interval)::date)`, [N, u, dev, hace]);
    // Citas de papel (sin los disparadores de la venta: aquí solo importa quién y cuándo pidió).
    let nOp = 0;
    const cita = async (u, hace) => { const k = await db.connect(); try { await k.query('set session_replication_role = replica'); await k.query(`insert into operations (number, client_key, kind, city_id, business_id, user_id, status, pay_mode, sent_at) values ($1, gen_random_uuid(), 'appointment', 'hzl', $2, $3, 'pending', 'local', now() - $4::interval)`, [`RA-${RUN}-${nOp++}`, N, u, hace]); } finally { await k.query('set session_replication_role = default').catch(() => undefined); k.release(); } };
    const U = await persona('Una'); await ver(U, null, '3 days'); for (let i = 0; i < 6; i++) await cita(U, '2 days');
    let c = await a.conv.conversionFicha(N); ok(c.vieron === 1 && c.pidieron === 1 && c.conv === null, 'una vista y seis citas: una persona de una; con tan pocas, sin cifra (antes, 600 %)'); ok(min === 20, 'el mínimo son 20 personas');
    for (let i = 0; i < min; i++) { const g = await persona(`G${i}`); gente.push(g); await ver(g, null, '3 days'); await ver(g, null, '1 day'); }
    await cita(gente[0], '5 days'); // pidió ANTES de verla en la ventana: no cuenta
    c = await a.conv.conversionFicha(N); ok(c.vieron === min + 1 && c.pidieron === 1 && c.conv === Math.round(1000 / (min + 1)) / 10, `quien pidió antes de verla no cuenta (${c.pidieron} de ${c.vieron}: ${c.conv} %)`);
    const dev = crypto.randomUUID(), S = await persona('Entra'); await ver(null, dev, '4 days'); await ver(S, dev, '3 days'); await cita(S, '1 day');
    c = await a.conv.conversionFicha(N); ok(c.vieron === min + 2 && c.pidieron === 2, 'quien la vio sin entrar y entró después es una sola persona');
    for (const g of gente) await cita(g, '1 hour'); for (const g of gente) await cita(g, '1 hour');
    c = await a.conv.conversionFicha(N); ok(c.conv === 100, 'todas pidieron, y más de una vez: 100 %, nunca más');
  }

  if (corre('4')) {
    console.log('4 · La hora del Super Admin');
    const { horaAdmin, SOLO_HORA } = cargarApp('apps/web/lib/hora-admin.ts');
    ok(horaAdmin('2026-12-22T21:53:00Z', false) === '22 dic, 4:53 PM' && horaAdmin('2026-12-22T21:53:00Z', true) === 'Dec 22, 4:53 PM', '«4:53 PM» en español y en inglés');
    ok(horaAdmin('2026-12-22T14:03:00Z', false, SOLO_HORA) === '9:03 AM' && horaAdmin('2026-12-22T21:53:00Z', false, { year: 'numeric' }) === '22 dic 2026, 4:53 PM', 'la hora sola y con el año');
    const malas = [], ver = (d) => { for (const x of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, x.name); if (x.isDirectory()) ver(f); else if (/\.tsx?$/.test(x.name) && /minute: "|timeStyle|toLocaleTimeString/.test(fs.readFileSync(f, 'utf8'))) malas.push(path.relative(ENT.RAIZ, f)); } };
    ver(path.join(ENT.RAIZ, 'apps/web/app/admin'));
    ok(malas.length === 0, `ninguna pantalla del admin escribe la hora por su cuenta${malas.length ? `: ${malas.join(', ')}` : ''}`);
  }

  if (corre('5')) {
    console.log('5 · La pantalla');
    const { chromium } = require('playwright'), B = ENT.B, OUT = ENT.S + '/cap/', br = await chromium.launch(), err = [];
    const vis = async (l) => { const n = await l.count(); for (let i = 0; i < n; i++) if (await l.nth(i).isVisible()) return l.nth(i); return null; };
    const espera = async (f, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await f()) return true; await new Promise((s) => setTimeout(s, 250)); } return false; };
    const texto = async (p) => (await p.innerText('body')).replace(/\s+/g, ' '), contiene = (p, t) => espera(async () => (await texto(p)).includes(t));
    const clic = async (p, t) => { const l = p.getByText(t, { exact: true }); if (!(await espera(async () => !!(await vis(l))))) throw new Error(`no se ve «${t}»`); await (await vis(l)).click(); };
    const api = (p, u, x) => p.evaluate(async ([u, x]) => (await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) })).json(), [u, x]);
    const TEL = '5705550199', nueva = async (w, h) => { const p = await (await br.newContext({ viewport: { width: w, height: h } })).newPage(); p.on('pageerror', (e) => err.push(e.message)); await p.goto(B + '/entrar'); await q('delete from otp_codes'); const c = await api(p, '/api/cuenta/codigo', { telefono: TEL }); await api(p, '/api/cuenta/verificar', { telefono: TEL, codigo: c.codigoPrueba }); return p; };
    const mov = await nueva(390, 844), ad = await nueva(1360, 900), ADM = (await q1(`select id::text from users where phone = $1`, [`+1${TEL}`])).id;
    const N = await negocio('pantalla');
    const cs = (await q1(`insert into sensitive_changes (type, target_kind, target_id, city_id, payload, reason, requested_by) values ('changeCategory', 'business', $1, 'hzl', '{"from":"NEG-FOOD","to":"NEG-HOGAR"}', 'prueba pantalla', $2) returning id`, [N, ADM])).id;
    const caso = (await q1(`insert into queue_items (queue, subject_kind, subject_id, city_id, business_id) values ('cambio', 'sensitive_change', $1, 'hzl', $2) returning id::text`, [cs, N])).id;
    await ad.goto(`${B}/admin/negocios/${N}`); ok(await contiene(ad, 'Retirar mi pedido'), 'el 360° del negocio también ofrece «Retirar mi pedido»');
    await ad.screenshot({ path: OUT + 'ra-360-d.png', fullPage: true });
    await mov.goto(`${B}/admin/colas?cola=cambio&caso=${caso}`);
    ok(await contiene(mov, 'Retirar mi pedido') && !(await texto(mov)).includes('Aplicar cambio'), 'quien lo pidió ve «Retirar mi pedido» y no «Aplicar cambio»');
    await mov.screenshot({ path: OUT + 'ra-retirar-m.png', fullPage: true });
    await clic(mov, 'Retirar mi pedido'); await clic(mov, 'Me equivoqué en un dato.'); await clic(mov, 'Retirar');
    ok(await espera(async () => (await q1(`select status as s from sensitive_changes where id = $1`, [cs])).s === 'withdrawn'), 'en la pantalla, queda retirado');
    await ad.goto(`${B}/admin/negocios/${N}`);
    ok(await contiene(ad, 'Cambiar categoría') && !(await texto(ad)).includes(cs), 'el 360° vuelve a ofrecer «Cambiar categoría»');
    await ad.goto(`${B}/admin/negocios/${N}?tab=oper`); ok(await contiene(ad, 'Sin datos suficientes'), 'la conversión sin vistas: «Sin datos suficientes»');
    await ad.screenshot({ path: OUT + 'ra-conversion-d.png', fullPage: true });
    const id = (await q1(`insert into fee_rules (kind, rate_bp, effective_from, created_by, reason) values ('renta', 2900, now() + interval '30 days', $1, 'prueba pantalla') returning id::text`, [ADM])).id;
    await ad.goto(`${B}/admin/planes?tab=fees`);
    ok(await contiene(ad, 'Anular la programada'), 'la comisión programada trae «Anular la programada»');
    await ad.screenshot({ path: OUT + 'ra-comision-d.png', fullPage: true });
    // Puede haber otras programadas: la de esta prueba es la de 29 %.
    await (await vis(ad.locator('div').filter({ hasText: '29 %' }).filter({ has: ad.getByText('Anular la programada', { exact: true }) }).last().getByText('Anular la programada', { exact: true }))).click();
    await clic(ad, 'Se programó por error.'); await clic(ad, 'Anular');
    ok(await espera(async () => (await q1(`select voided_at is not null as v from fee_rules where id = $1`, [id])).v), 'en la pantalla, queda anulada');
    await ad.reload(); ok(await espera(async () => !(await texto(ad)).includes('29 %')), 'y sale de la lista; la de hoy sigue');
    await ad.goto(`${B}/admin`); const t = await texto(ad); ok(!/\d ?(?:[ap]\. ?m\.|[ap]m\b)/.test(t), 'Hoy: ninguna hora con «p.m.» ni «pm»');
    ok(err.length === 0, 'sin errores en el navegador' + (err.length ? ': ' + err.join(' | ') : ''));
    await br.close();
  }
  console.log(`${fallas ? '✗' : 'OK'} admin-retirar-y-anular · ${checks - fallas}/${checks}`);
  process.exit(fallas ? 1 : 0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
