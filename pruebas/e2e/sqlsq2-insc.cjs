// 2.ª tanda de «Consultas que ninguna prueba ejecuta» (30 nov, Sonnet) · lib/inscripciones.ts (cursos, clases, programas de niños y membresías): las 15 consultas que
// ninguna prueba ejecutaba (la medida de pruebas/lib/consultas-medir.cjs), por el camino REAL de cada acción (panel: acciones-insc.ts con accesoPanel(«ord») y yo() de verdad;
// la persona: inscribirme/acciones.ts; sin servidor) y de la lib (el barrido vencerInsc, bookingInsc, inscDetalle), y su EFECTO en la base:
//   1. Iglesias con Free: el tope de solicitudes al mes (free_ops_cap, de Configuración): la pantalla lo dice (tope) y el servidor rechaza la que pasa.
//   2. Inscripción de punta a punta: enviar → el lugar confirma → «empezó» → «terminó» con certificado (cert_given) y sin él; el detalle del panel (lo que dejó la persona, nota y
//      la línea de tiempo) para ese negocio y no para otro.
//   3. El grupo: «empezó» y «terminó» para todas las inscripciones confirmadas de un grupo (no las pendientes, no las de otro grupo; uno que todavía no empieza, uno cancelado
//      o uno ajeno se rechazan); el barrido pone «en curso» a quien empieza hoy, el grupo en «empezó», «terminó» sin marcar a los 7 días y cierra los grupos que terminaron.
//   4. Niños (cupo por edad): cancelar una inscripción del lugar devuelve el cupo de la edad (nunca pasa de 20); la lista de espera por edad: anotarse (una sola vez; edad que no
//      existe), salir (solo la propia), ofrecer el cupo (solo con cupo libre) y el barrido vence la oferta y se la pasa a la siguiente.
//   5. Permisos: sin sesión, de otro sitio, sin la parte «ord», otra categoría y el dueño de otro negocio: nada cambia.
// Precondiciones propias (corre dos veces seguidas): sus dueños, negocios, servicios, grupos e inscripciones nuevos en cada corrida; el barrido global corre UNA vez (el de
// «grupo que empieza hoy» no se puede filtrar); Configuración vuelve a su valor; al salir se cancelan los grupos, se retiran las listas de espera y se decide lo abierto.
// Uso: node pruebas/e2e/sqlsq2-insc.cjs   (la base y DATABASE_URL, como las demás: $PRUEBAS_SECRETOS). Cada comprobación escribe «✓ …» o «✗ …» (pruebas/lib/sq2-comun.cjs › ok) y el total al final.
const crypto = require('crypto');
const { arnes } = require('../lib/sq2-comun.cjs');
const { hoyCiudad } = require('../lib/hoy-ciudad.cjs');
const fecha = (n) => hoyCiudad('America/New_York', new Date(Date.now() + n * 864e5)); // el día de la ciudad, no el de UTC

(async () => {
  const H = arnes(), { P, q1, db, ok, igual, noOk, noMsg, sinAcceso, n1, filas } = H;
  const Pz = P.accion('app/panel/acciones-insc'), Fi = P.accion('app/(app)/n/[id]/inscribirme/acciones'), Ic = P.accion('app/(app)/insc/[num]/acciones'), L = P.accion('lib/inscripciones');
  let capAntes;
  try {
    const dueno = await H.persona('Duena'), otro = await H.persona('Otro'), sinOrd = await H.persona('SinOrd'), duenoFe = dueno, duenoNi = dueno; // la misma dueña para sus tres negocios (menos teléfonos)
    const u1 = await H.persona('Alumna1'), u2 = await H.persona('Alumna2'), u3 = await H.persona('Alumna3'), w1 = u1, w2 = u2, w3 = u3; // las mismas tres personas esperan en la lista
    const edu = await H.negocio('NEG-EDU', dueno, null, 'pro'), E = edu.id, edu2 = await H.negocio('NEG-EDU', otro, null, 'pro'), E2 = edu2.id;
    const fe = await H.negocio('NEG-FE', duenoFe, null, 'free'), F = fe.id, ni = await H.negocio('NEG-NINOS', duenoNi, null, 'pro'), Nn = ni.id;
    const tienda = await H.negocio('NEG-FOOD', dueno, null, 'pro');
    await P.equipoCon(E, sinOrd, ['cat'], 'Sin pedidos');
    const dia = (n) => `((now() at time zone 'America/New_York')::date + ${n})`;
    const SIN = { total: 0, deposito: 0 }; // lo que enseña la pantalla de Iglesias: nada se cobra en la app (S-48)
    const svc = async (b, kind, nombre, attrs = {}) => (await q1(`insert into items (business_id, module, name, price_cents, svc_kind, svc_attrs, sell, status) values ($1, 'svc', $2::jsonb, 2500, $3, $4::jsonb, true, 'live') returning id::text`,
      [b, JSON.stringify({ es: nombre, en: `${nombre} EN` }), kind, JSON.stringify(attrs)])).id;
    const grupo = async (b, item, desde, hasta, cupos = 5, usados = 0, estado = 'open') => (await q1(`insert into class_groups (business_id, city_id, item_id, label, starts_on, ends_on, seats_total, seats_booked, status, purpose)
      values ($1, 'hzl', $2::bigint, '{"es":"Grupo sq2","en":"Group sq2"}'::jsonb, ${dia(desde)}, ${hasta == null ? 'null' : dia(hasta)}, $3, $4, $5, 'insc') returning id::text`, [b, item, cupos, usados, estado])).id;
    const insc = async (b, user, status, det, detalle = null) => {
      const num = `I-${(await q1(`select nextval('insc_seq')::text as n`)).n}`;
      await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, status_detail, details, party_size, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, confirmed_at)
        values ($1, 'enrollment', 'hzl', $2, $3, $4, $5, $6::jsonb, 1, 2500, 2500, 0, 'local', $7, true, now()) returning id`,
        [num, b, user, status, detalle, JSON.stringify({ rubro: 'edu', k: 'clase', for: 'yo', svc: { es: 'Clase sq2', en: 'Class sq2' }, ...det }), crypto.randomUUID()]);
      return num;
    };
    const o = async (num) => q1(`select status, status_detail as detalle, details->>'cert_given' as cert, done_at is not null as hecha from operations where number = $1`, [num]);
    const ev = async (num, k) => n1(`select count(*)::int as n from operation_events e join operations o on o.id = e.operation_id where o.number = $1 and e.kind = $2`, [num, k]);
    const g = async (id) => q1(`select status, seats_booked from class_groups where id = $1::bigint`, [id]);

    // ─────────────────────────────── 1 · Iglesias con Free: el tope de solicitudes al mes ───────────────────────────────
    console.log('1 · Iglesias con Free: el tope de solicitudes al mes');
    const curso = await svc(F, 'curso', 'Catecismo sq2'), gF = await grupo(F, curso, 6, 40);
    capAntes = (await q1(`select value::text as v from platform_config where key = 'free_ops_cap'`))?.v ?? null;
    await db.query(`insert into platform_config (key, value) values ('free_ops_cap', '1'::jsonb) on conflict (key) do update set value = excluded.value`);
    let b0 = await L.bookingInsc(F, curso, u1);
    ok(b0 && b0.free === true && b0.tope === false, 'la pantalla de la iglesia con Free todavía recibe solicitudes (tope: no)');
    await P.sesion(u1);
    const r1 = await Fi.inscribirmeAccion(F, { visto: SIN, svc: curso, grupo: gF, para: 'yo', clave: crypto.randomUUID() });
    ok(r1.ok && r1.numero, 'la primera solicitud del mes entra');
    igual(await q1(`select free_quota_month is not null as cuota, status from operations where number = $1`, [r1.numero]), { cuota: true, status: 'pending' }, 'cuenta para el tope del mes y queda pendiente');
    b0 = await L.bookingInsc(F, curso, u2);
    ok(b0 && b0.tope === true, 'con el tope en 1, la pantalla dice que ya se llegó (tope: sí)');
    await P.sinSesion(); await P.sesion(u2);
    noMsg(await Fi.inscribirmeAccion(F, { visto: SIN, svc: curso, grupo: gF, para: 'yo', clave: crypto.randomUUID() }), 'y el servidor rechaza la solicitud que pasa del tope («llama a la oficina»)');
    igual(await n1(`select count(*)::int as n from operations where business_id = $1 and kind = 'enrollment'`, [F]), 1, 'solo hay una solicitud');
    if (capAntes) await db.query(`update platform_config set value = $1::jsonb where key = 'free_ops_cap'`, [capAntes]); else await db.query(`delete from platform_config where key = 'free_ops_cap'`);
    capAntes = undefined;
    // Consejería (neutra): la nota va cifrada, nunca en la inscripción; el panel la lee y cada lectura queda en la auditoría.
    const cons = await svc(F, 'clase', 'Consejería pastoral sq2'), dia3 = (await q1(`select ((now() at time zone 'America/New_York')::date + 3)::text as d`)).d;
    await P.sinSesion(); await P.sesion(u3);
    const rc = await Fi.inscribirmeAccion(F, { visto: SIN, svc: cons, para: 'yo', clave: crypto.randomUUID(), nota: 'Necesito orar con alguien', fecha: dia3, franja: 'tarde' });
    ok(rc.ok && rc.numero, 'una persona pide consejería en la iglesia (fecha y franja) con una nota privada');
    igual(await q1(`select o.customer_note, (p.note_enc is not null) as cifrada from operations o join op_private p on p.operation_id = o.id and p.reason = 'fe' where o.number = $1`, [rc.numero]), { customer_note: null, cifrada: true }, 'la nota queda cifrada aparte y no en la inscripción');
    const dn = await L.inscDetalle(F, rc.numero, duenoFe);
    ok(dn && dn.nota === 'Necesito orar con alguien' && dn.notaPrivada === true, 'la oficina de la iglesia lee la nota (privada) en el detalle');
    igual(await n1(`select count(*)::int as n from audit_entries where action = 'insc.ver_nota_fe' and target_id = $1 and actor_id = $2`, [rc.numero, duenoFe]), 1, 'y esa lectura queda en la auditoría');
    ok((await L.inscDetalle(F, rc.numero, duenoFe)).nota === 'Necesito orar con alguien' && await n1(`select count(*)::int as n from audit_entries where action = 'insc.ver_nota_fe' and target_id = $1`, [rc.numero]) === 2, 'cada vez que se lee deja su línea');
    ok(await L.inscDetalle(E, rc.numero, dueno) === null, 'otro negocio no abre esa inscripción');

    // ─────────────────────────────── 2 · Una inscripción de punta a punta ───────────────────────────────
    console.log('2 · Inscripción: enviar, confirmar, empezó, terminó (con certificado)');
    const cl = await svc(E, 'clase', 'Inglés sq2', { cert: { es: 'Constancia de inglés', en: 'English certificate' }, oficial: false }), gA = await grupo(E, cl, 6, 40);
    await P.sinSesion(); await P.sesion(u1);
    const a1 = await Fi.inscribirmeAccion(E, { visto: { total: 2500, deposito: 0 }, svc: cl, grupo: gA, para: 'yo', clave: crypto.randomUUID(), nota: 'Tengo un horario partido' }), a2 = await (async () => { await P.sinSesion(); await P.sesion(u2); return Fi.inscribirmeAccion(E, { visto: { total: 2500, deposito: 0 }, svc: cl, grupo: gA, para: 'yo', clave: crypto.randomUUID() }); })();
    ok(a1.ok && a2.ok, 'dos personas se inscriben al grupo (pendientes)');
    await P.sinSesion(); await P.sesion(dueno);
    ok((await Pz.inscResponder(E, a1.numero, 'confirmar')).ok && (await Pz.inscResponder(E, a2.numero, 'confirmar')).ok, 'el lugar confirma las dos');
    igual([(await o(a1.numero)).status, (await o(a2.numero)).status], ['confirmed', 'confirmed'], 'quedan confirmadas');
    // 23 dic · S-50: antes de su fecha no empieza ni termina, ni para la persona ni para el grupo. Después se trae la fecha a hoy, como si hubieran pasado los días.
    noOk(await Pz.inscMarcar(E, a1.numero, 'empezo'), 'seis días antes no se puede marcar «empezó»');
    noOk(await Pz.inscMarcar(E, a1.numero, 'termino', true), 'ni «terminó»');
    igual([(await o(a1.numero)).status, (await o(a1.numero)).detalle, await ev(a1.numero, 'insc_start')], ['confirmed', null, 0], 'y sigue confirmada, sin historial nuevo');
    await db.query(`update class_groups set starts_on = $2::date where id = $1::bigint`, [gA, fecha(0)]);
    await db.query(`update operations set details = details || jsonb_build_object('starts_on', $2::text) where number = any($1::text[])`, [[a1.numero, a2.numero], fecha(0)]);
    ok((await Pz.inscMarcar(E, a1.numero, 'empezo')).ok, 'el lugar marca «empezó» la primera');
    igual((await o(a1.numero)).detalle, 'started', 'queda «en curso» (status_detail = started)');
    igual(await ev(a1.numero, 'insc_start'), 1, 'y una línea «insc_start» en su historial');
    ok((await Pz.inscMarcar(E, a1.numero, 'empezo')).ok && await ev(a1.numero, 'insc_start') === 1, 'marcarla otra vez no repite la línea');
    ok((await Pz.inscMarcar(E, a1.numero, 'termino', true)).ok, 'marca «terminó» con certificado');
    igual(await o(a1.numero), { status: 'done', detalle: 'started', cert: 'true', hecha: true }, 'queda terminada, con done_at y certificado entregado (cert_given)');
    igual(await ev(a1.numero, 'insc_cert'), 1, 'la línea del historial es «insc_cert»');
    ok((await Pz.inscMarcar(E, a2.numero, 'termino', false)).ok, 'la segunda termina sin certificado');
    igual([(await o(a2.numero)).status, (await o(a2.numero)).cert], ['done', 'false'], 'queda terminada y el certificado no se da (cert_given: false)');
    igual(await ev(a2.numero, 'insc_done'), 1, 'con la línea «insc_done»');
    noOk(await Pz.inscMarcar(E, a1.numero, 'termino', true), 'una ya terminada no vuelve a marcarse («ya cambió»)');
    noOk(await Pz.inscMarcar(E, 'I-999999999', 'empezo'), 'una que no existe');
    noOk(await Pz.inscMarcar(E, a1.numero, 'raro'), 'un paso que no existe');
    // El detalle del panel: lo que dejó la persona, para ESTE negocio y nadie más; la vista queda en el historial.
    const det = await L.inscDetalle(E, a1.numero, dueno);
    ok(det && det.numero === a1.numero && det.nota === 'Tengo un horario partido' && det.historial.length >= 4, 'el detalle trae la nota de la persona y su historial (enviada, confirmada, empezó, certificado)');
    ok(await L.inscDetalle(E2, a1.numero, otro) === null, 'el otro negocio no ve esa inscripción');
    ok(await L.inscDetalle(E, 'I-999999999', dueno) === null, 'ni una que no existe');

    // ─────────────────────────────── 3 · El grupo y el barrido ───────────────────────────────
    console.log('3 · El grupo: «empezó» y «terminó» para todos, y el barrido');
    const gB = await grupo(E, cl, 0, 30), gOtro = await grupo(E, cl, 0, 30), gFuturo = await grupo(E, cl, 9, 40), gCx = await grupo(E, cl, 0, 30, 5, 0, 'cancelled');
    const d = (g0) => ({ group_id: g0, item_id: cl, starts_on: fecha(0), cert: { es: 'x', en: 'x' } });
    const i1 = await insc(E, u1, 'confirmed', d(gB)), i2 = await insc(E, u2, 'confirmed', d(gB)), iPend = await insc(E, u3, 'pending', d(gB)), iOtro = await insc(E, u3, 'confirmed', d(gOtro)), iBaja = await insc(E, u1, 'confirmed', d(gB), 'cancel_req');
    ok((await Pz.inscMarcarGrupo(E, gB, 'empezo')).ok, 'el lugar marca «empezó» el grupo');
    igual([(await o(i1)).detalle, (await o(i2)).detalle], ['started', 'started'], 'las dos confirmadas quedan en curso');
    igual([(await o(iPend)).detalle, (await o(iOtro)).detalle, (await o(iBaja)).detalle], [null, null, 'cancel_req'], 'la pendiente, la de otro grupo y la que pidió la baja no se tocan');
    igual((await g(gB)).status, 'started', 'y el grupo queda «started»');
    noOk(await Pz.inscMarcarGrupo(E, gB, 'termino', true), 'con una solicitud sin contestar el grupo no se cierra');
    igual([(await g(gB)).status, (await o(i1)).status, (await o(iPend)).status], ['started', 'confirmed', 'pending'], 'y nada cambió');
    ok((await Pz.inscResponder(E, iPend, 'nohay')).ok, 'el lugar la contesta');
    ok((await Pz.inscMarcarGrupo(E, gB, 'termino', true)).ok, 'luego marca «terminó» con certificado');
    igual([(await o(i1)).status, (await o(i1)).cert, (await o(i2)).status], ['done', 'true', 'done'], 'las dos terminan, con certificado');
    igual((await g(gB)).status, 'finished', 'el grupo queda «finished»');
    noOk(await Pz.inscMarcarGrupo(E, gB, 'termino'), 'uno que ya terminó no se marca otra vez');
    noOk(await Pz.inscMarcarGrupo(E, gCx, 'empezo'), 'uno cancelado tampoco');
    noOk(await Pz.inscMarcarGrupo(E, gFuturo, 'empezo'), 'uno que todavía no empieza («empieza el …»)');
    igual((await g(gFuturo)).status, 'open', 'sigue abierto');
    noOk(await Pz.inscMarcarGrupo(E, '999999999', 'empezo'), 'uno que no existe');
    noOk(await Pz.inscMarcarGrupo(E, 'abc', 'empezo'), 'un número que no es');
    await P.sinSesion(); await P.sesion(otro);
    noOk(await Pz.inscMarcarGrupo(E2, gOtro, 'empezo'), 'el dueño de otro negocio no marca el grupo ajeno (por su sitio: ese grupo no es suyo)');
    igual((await g(gOtro)).status, 'open', 'el grupo ajeno sigue abierto');
    await P.sinSesion(); await P.sesion(dueno);
    // El barrido: empieza hoy → en curso; el grupo que empieza hoy → «empezó» (solo el barrido sin filtro); terminó hace 7 días → «sin marcar».
    const iHoy = await insc(E, u1, 'confirmed', { ...d(gOtro), starts_on: fecha(0) });
    const iVieja = await insc(E, u2, 'confirmed', { item_id: cl, group_id: null, starts_on: fecha(-3), ends_on: fecha(-12) });
    const iFutura = await insc(E, u3, 'confirmed', { ...d(gFuturo), starts_on: fecha(9) });
    ok(await L.vencerInsc({ negocio: E }) >= 2, 'el barrido de este negocio hace su trabajo');
    igual((await o(iHoy)).detalle, 'started', 'la que empieza hoy pasa a «en curso»');
    igual(await ev(iHoy, 'insc_start'), 1, 'con su línea del sistema «insc_start»');
    igual([(await o(iVieja)).status, (await o(iVieja)).detalle], ['done', 'sin_marcar'], 'la que terminó hace más de 7 días y nadie marcó queda «sin marcar»');
    igual(await ev(iVieja, 'insc_done'), 1, 'con su línea «insc_done»');
    igual([(await o(iFutura)).status, (await o(iFutura)).detalle], ['confirmed', null], 'la de dentro de 9 días no se toca');
    // «Mañana empiezas»: un recordatorio, una sola vez (aunque el barrido corra dos veces).
    const iManana = await insc(E, u3, 'confirmed', { item_id: cl, group_id: null, starts_on: fecha(1) });
    const avR = await n1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'insc_empieza'`, [u3]);
    await L.vencerInsc({ negocio: E, numero: iManana });
    await L.vencerInsc({ negocio: E, numero: iManana });
    igual(await ev(iManana, 'insc_remind'), 1, 'la que empieza mañana lleva un solo «insc_remind»');
    igual(await n1(`select count(*)::int as n from notifications where user_id = $1::uuid and tpl = 'insc_empieza'`, [u3]), avR + 1, 'y la persona recibe un solo aviso «mañana empiezas»');
    const gHoy = await grupo(E, cl, 0, 20), gAcabo = await grupo(E, cl, -30, -20, 5, 0, 'started');
    await L.vencerInsc();
    igual((await g(gHoy)).status, 'started', 'el barrido general pone «started» al grupo que empieza hoy');
    igual((await g(gAcabo)).status, 'finished', 'y «finished» al que acabó hace más de 7 días');
    igual((await g(gFuturo)).status, 'open', 'el de dentro de 9 días sigue abierto');

    // ─────────────────────────────── 4 · Niños: cupo por edad y lista de espera ───────────────────────────────
    console.log('4 · Niños: el cupo por edad y la lista de espera');
    const sem = await svc(Nn, 'semana', 'Guardería sq2');
    const banda = async (n) => (await q1(`insert into care_openings (business_id, city_id, band_min, band_max, label, openings, sort) values ($1, 'hzl', 2, 4, '{"es":"2 a 4 años","en":"2 to 4 years"}'::jsonb, $2, 0) returning id::text`, [Nn, n])).id;
    const bA = await banda(3), bLleno = await banda(0);
    const openings = async (id) => (await q1(`select openings from care_openings where id = $1::bigint`, [id])).openings;
    const nic = await insc(Nn, u1, 'confirmed', { rubro: 'ninos', k: 'semana', item_id: sem, band_id: bA, for: 'hijo' });
    await P.sinSesion(); await P.sesion(duenoNi);
    ok((await Pz.inscCancelarNeg(Nn, nic, 'Cerramos esa semana por mantenimiento')).ok, 'el lugar cancela la inscripción de un niño');
    igual(await openings(bA), 4, 'el cupo de la edad vuelve (3 → 4)');
    igual((await o(nic)).status, 'cancelled', 'y la inscripción queda cancelada');
    const bTope = await banda(20), nic2 = await insc(Nn, u2, 'confirmed', { rubro: 'ninos', k: 'semana', item_id: sem, band_id: bTope, for: 'hijo' });
    ok((await Pz.inscCancelarNeg(Nn, nic2, 'Otro motivo del lugar')).ok && await openings(bTope) === 20, 'el cupo de una edad nunca pasa de 20');
    noOk(await Pz.inscCancelarNeg(Nn, nic, 'Otra vez'), 'cancelar la que ya se canceló');
    igual(await openings(bA), 4, 'no devuelve el cupo dos veces');
    // La lista de espera por edad.
    await P.sinSesion(); await P.sesion(w1);
    const e1 = await Fi.esperaAccion(Nn, sem, null, bLleno);
    ok(e1.ok, 'la primera persona se anota a la lista de espera de una edad');
    noMsg(await Fi.esperaAccion(Nn, sem, null, bLleno), 'anotarse dos veces se rechaza («ya estás»)');
    noMsg(await Fi.esperaAccion(Nn, sem, null, '999999999'), 'una edad que no existe');
    noMsg(await Fi.esperaAccion(E, cl, null, bLleno), 'una edad que es de otro negocio');
    noMsg(await Fi.esperaAccion(tienda.id, cl, null, null), 'un negocio que no es de inscripciones');
    const ent = async (u, b) => (await q1(`select id::text, status from waitlist_entries where user_id = $1::uuid and band_id = $2::bigint order by waitlist_entries.id desc limit 1`, [u, b]));
    const W1 = await ent(w1, bLleno);
    igual(W1.status, 'waiting', 'queda esperando');
    await P.sinSesion(); await P.sesion(w2);
    ok((await Fi.esperaAccion(Nn, sem, null, bLleno)).ok, 'la segunda persona se anota');
    const W2 = await ent(w2, bLleno);
    ok(!(await Fi.salirEsperaAccion(W1.id)).ok, 'salir de la lista de otra persona se rechaza');
    igual((await ent(w1, bLleno)).status, 'waiting', 'la primera sigue esperando');
    ok((await Fi.salirEsperaAccion(W2.id)).ok, 'la segunda sale de la lista');
    igual((await ent(w2, bLleno)).status, 'left', 'queda «left» (nada se borra)');
    ok(!(await Fi.salirEsperaAccion(W2.id)).ok, 'salir otra vez: ya no está');
    ok(!(await Fi.salirEsperaAccion('abc')).ok, 'una lista con un número que no es');
    // Ofrecer el cupo: sin cupo libre se rechaza; con cupo, la persona recibe la oferta.
    await P.sinSesion(); await P.sesion(duenoNi);
    noOk(await Pz.inscOfrecer(Nn, W1.id), 'sin cupo libre en esa edad no se ofrece');
    igual((await ent(w1, bLleno)).status, 'waiting', 'sigue esperando');
    await db.query(`update care_openings set openings = 1 where id = $1::bigint`, [bLleno]);
    const av0 = await n1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [w1]);
    ok((await Pz.inscOfrecer(Nn, W1.id)).ok, 'con un cupo libre se le ofrece');
    igual(await q1(`select status, offered_until > now() as vive, offered_by::text as por from waitlist_entries where id = $1::bigint`, [W1.id]), { status: 'offered', vive: true, por: duenoNi }, 'queda «offered», con su plazo y quién la ofreció');
    ok(await n1(`select count(*)::int as n from notifications where user_id = $1::uuid`, [w1]) === av0 + 1, 'y a la persona le llega el aviso de la oferta');
    // Una oferta viva aparta el cupo: la siguiente persona ya no tiene cupo libre que se le ofrezca.
    await P.sinSesion(); await P.sesion(w3);
    ok((await Fi.esperaAccion(Nn, sem, null, bLleno)).ok, 'una tercera persona se anota');
    const W3 = await ent(w3, bLleno);
    await P.sinSesion(); await P.sesion(duenoNi);
    noOk(await Pz.inscOfrecer(Nn, W3.id), 'con la oferta viva el cupo ya está apartado: no se ofrece a la tercera');
    // La oferta vence: el barrido la marca «expired» y, como el cupo queda libre, se la ofrece a la siguiente.
    await db.query(`update waitlist_entries set offered_until = now() - interval '1 minute' where id = $1::bigint`, [W1.id]);
    ok(await L.vencerInsc({ negocio: Nn }) >= 1, 'el barrido de este negocio ve la oferta vencida');
    igual(await q1(`select status from waitlist_entries where id = $1::bigint`, [W1.id]), { status: 'expired' }, 'la oferta queda «expired»');
    igual((await ent(w3, bLleno)).status, 'offered', 'y el cupo se le ofrece a la siguiente de la lista');

    // ─────────────────────────────── 5 · Permisos ───────────────────────────────
    console.log('5 · Permisos (cada rechazo, sobre algo que CON acceso sí cambiaría)');
    // Un grupo que empieza HOY con una inscripción confirmada (marcarla o el grupo sí la cambiaría), y una persona esperando una edad con cupo libre (ofrecerle sí la cambiaría).
    const gP = await grupo(E, cl, 0, 30), iP = await insc(E, u1, 'confirmed', { item_id: cl, group_id: gP, starts_on: fecha(0) });
    const bP = await banda(2);
    await P.sinSesion(); await P.sesion(w2);
    ok((await Fi.esperaAccion(Nn, sem, null, bP)).ok, 'una persona espera en una edad con cupo libre');
    const WP = (await ent(w2, bP)).id;
    const foto = async () => JSON.stringify([await o(iP), await g(gP), (await q1(`select status from waitlist_entries where id = $1::bigint`, [WP])).status, await openings(bP)]);
    const antes = await foto();
    igual(JSON.parse(antes).slice(2), ['waiting', 2], 'punto de partida: inscripción confirmada, grupo abierto, persona esperando con cupo');
    const intentosE = async (m) => {
      sinAcceso(await Pz.inscMarcar(E, iP, 'empezo'), `${m}: no marca la inscripción`);
      sinAcceso(await Pz.inscMarcarGrupo(E, gP, 'empezo'), `${m}: no marca el grupo`);
      sinAcceso(await Pz.inscCancelarNeg(E, iP, 'No tengo permiso'), `${m}: no cancela la inscripción`);
      sinAcceso(await Pz.inscCancelarGrupo(E, gP, 'No tengo permiso'), `${m}: no cancela el grupo`);
      sinAcceso(await Pz.inscOfrecer(Nn, WP), `${m}: no ofrece el cupo`);
      igual(await foto(), antes, `${m}: nada cambió`);
    };
    await P.sinSesion(); await intentosE('sin sesión');
    await P.sesion(sinOrd); await intentosE('el equipo sin «Hoy y pedidos»');
    await P.sinSesion(); await P.sesion(otro); await intentosE('el dueño de otro negocio, con los ids de este');
    P.otroOrigen(true); await P.sinSesion(); await P.sesion(dueno); await intentosE('una petición de otro sitio'); P.otroOrigen(false);
    await P.sinSesion(); await P.sesion(dueno);
    sinAcceso(await Pz.inscMarcar(tienda.id, iP, 'empezo'), 'una categoría que no es de inscripciones no usa estas acciones');
    // El dueño de OTRO negocio de inscripciones, por el SUYO (tiene acceso), con ids de este: solo lo frena el filtro «business_id» de cada consulta.
    await P.sinSesion(); await P.sesion(otro);
    noOk(await Pz.inscMarcar(E2, iP, 'empezo'), 'por su negocio no marca una inscripción de este');
    noOk(await Pz.inscMarcarGrupo(E2, gP, 'empezo'), 'ni un grupo de este');
    noOk(await Pz.inscCancelarNeg(E2, iP, 'Motivo del otro lugar'), 'ni cancela una inscripción de este');
    noOk(await Pz.inscCancelarGrupo(E2, gP, 'Motivo del otro lugar'), 'ni cancela un grupo de este');
    noOk(await Pz.inscOfrecer(E2, WP), 'ni ofrece el cupo de una lista de espera de este');
    igual(await foto(), antes, 'nada cambió');
    // La persona: otra persona no sale de la lista ajena ni se anota donde no hay (sin sesión tampoco).
    await P.sinSesion();
    noMsg(await Fi.esperaAccion(Nn, sem, null, bP), 'sin sesión no se anota a la lista de espera');
    ok(!(await Fi.salirEsperaAccion(WP)).ok, 'sin sesión no se sale de la lista de otra persona');
    await P.sesion(w1);
    ok(!(await Fi.salirEsperaAccion(WP)).ok, 'otra persona no saca de la lista a quien espera');
    igual(await foto(), antes, 'nada cambió');
  } catch (e) { H.cae(e); }
  finally {
    // Configuración vuelve a su valor; los grupos de prueba se cancelan, las listas de espera se retiran, las inscripciones vivas y los casos abiertos se cierran (idempotente).
    try {
      if (capAntes !== undefined) { if (capAntes) await db.query(`update platform_config set value = $1::jsonb where key = 'free_ops_cap'`, [capAntes]); else await db.query(`delete from platform_config where key = 'free_ops_cap'`); }
      await db.query(`update waitlist_entries set status = 'left', updated_at = now() where status in ('waiting', 'offered') and business_id like 'sq2-%'`);
      await db.query(`update operations set status = 'cancelled', cancelled_by = 'system', cancelled_at = now(), cancel_reason = 'prueba sq2', respond_by = null where kind = 'enrollment' and business_id like 'sq2-%' and status in ('pending', 'confirmed', 'change_proposed')`);
      await db.query(`update class_groups set status = 'cancelled', cancel_reason = 'prueba sq2' where business_id like 'sq2-%' and status in ('open', 'started')`);
      await db.query(`update queue_items set status = 'decided', decision = 'prueba sq2', decided_at = now() where status = 'open' and business_id like 'sq2-%'`);
    } catch (e) { console.log('  (limpieza)', String(e.message).slice(0, 200)); }
    await H.fin();
  }
})();
