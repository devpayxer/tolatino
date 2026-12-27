// 23 dic · Seguridad · S-42 · Lo que recibe el negocio de quien aplicó a una vacante y del carro a cambio de una visita, con las funciones reales del servidor
// (pruebas/lib/ts-servidor.cjs) y la base local. Todo corre dentro de UNA transacción que se deshace al final: la base queda como estaba.
//   1. la solicitud: viva, retirada, no seleccionada (29 y 31 días), sin fecha, vacante cubierta, contratada, la vista del equipo, y la persona siempre lo suyo;
//   2. contestar, editar o republicar no reabre lo vencido;   3. el carro a cambio, antes y después de vis_purga_dias; la nota de la visita y el aviso.
// Con SOLICITANTE_REF=<commit> corre el código de ese commit (para ver el antes).
const ENT = require('../lib/entorno.cjs');
const { cargarApp } = require('../lib/ts-servidor.cjs');
const { telLibre } = require('../lib/negocio-nuevo.cjs');
process.env.DATABASE_URL = ENT.DBURL; process.env.AUTH_SECRET = process.env.AUTH_SECRET || ENT.AUTH_SECRET || 'solo-pruebas-solo-pruebas-solo-pruebas';
const { Client } = require(require.resolve('pg', { paths: [require('path').join(ENT.RAIZ, 'apps/web')] }));
const O = process.env.SOLICITANTE_REF ? { ref: process.env.SOLICITANTE_REF } : {};
let malos = 0; const ok = (c, m) => { console.log(`  ${c ? '✓' : '✗'}`, m); if (!c) malos++; };

(async () => {
  const cli = new Client({ connectionString: ENT.DBURL }); await cli.connect();
  // La base de la app, sobre esta misma transacción: sus «begin» son puntos de guardado.
  let n = 0;
  const cx = () => { const pila = []; return { release() {}, query: (q, v) => {
    if (q === 'begin') { pila.push(`sr${++n}`); return cli.query(`savepoint ${pila.at(-1)}`); }
    if (q === 'commit') return cli.query(`release savepoint ${pila.pop()}`);
    if (q === 'rollback') return pila.length ? cli.query(`rollback to savepoint ${pila.pop()}`) : Promise.resolve();
    return cli.query(q, v); } }; };
  const pool = { query: (q, v) => cli.query(q, v), connect: async () => cx() };
  const tx = async (fn) => { const c = cx(); await c.query('begin'); try { const r = await fn(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback'); throw e; } };
  const DB = { db: () => pool, tx, enTx: (c, fn) => (c ? fn(c) : tx(fn)), txAuditada: (_g, fn) => tx(fn) };
  let equipo = false;
  const VISTA = { soloLectura: () => equipo, marcarSoloLectura: () => { equipo = true; } }, AVISOS = { avisar: async (...a) => { avisosP.push(a); }, avisarNegocio: async (...a) => { avisos.push(a); } }, avisos = [], avisosP = [];
  const app = (rel) => cargarApp(rel, { 'apps/web/lib/db.ts': DB, 'apps/web/lib/vista-equipo.ts': VISTA, 'apps/web/lib/avisos.ts': AVISOS }, O);
  const q1 = async (q, v) => Object.values((await cli.query(q, v)).rows[0] ?? {})[0];
  await cli.query('begin');
  try {
    const J = app('apps/web/lib/jobs.ts'), V = app('apps/web/lib/visitas-inm.ts');
    const persona = () => q1(`insert into users (phone, phone_verified_at, first_name, last_name, home_city_id, is_test) values ($1, now(), 'Nora', 'Quintana', 'hzl', true) returning id`, [`+1${telLibre()}`]);
    const B = 'sabor-dominicano', NOTA = 'Puedo empezar el lunes';
    const vacante = (st = 'live', dias = 0, plazas = 1) => q1(`insert into job_postings (business_id, city_id, title, pay_from_cents, days, start_min, end_min, openings, status, published_at, created_at, updated_at, filled_at)
      values ($1, 'hzl', '{"es": "Cajera de prueba", "en": "Test cashier"}', 1200, '{1,2}', 540, 1020, $4, $2, now() - interval '200 days', now() - interval '200 days', now() - make_interval(days => $3), case when $2 = 'filled' then now() - make_interval(days => $3) end) returning id::text`, [B, st, dias, plazas]);
    const sol = async (job, st, { resp = null, ret = null, hace = 120 } = {}) => { const u = await persona(); return { u, job, id: await q1(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, phone, experience, days, languages, note, status, answered_at, withdrawn_at, created_at)
      values ('J-' || nextval('job_app_number_seq'), $1::bigint, $2, 'hzl', $3, 'Nora Isabel Quintana', '+15705550199', 1, '{1}', '{es}', $4, $5, now() - make_interval(days => $6), now() - make_interval(days => $7), now() - make_interval(days => $8)) returning id::text`, [job, B, u, NOTA, st, resp, ret, hace]) }; };
    const ve = async (s) => (await J.vacantePanel(B, s.job)).solicitudes.find((x) => x.id === s.id);
    const entera = (x) => x.name === 'Nora Isabel Quintana' && x.phone === '(570) 555-0199' && x.note === NOTA;
    const corta = (x) => x.name === 'Nora Q.' && x.phone === null && x.note === null && !/5550199|0199|Quintana|lunes/.test(JSON.stringify(x));
    const sinTel = (x) => x.name === 'Nora Isabel Quintana' && x.phone === null && x.note === NOTA; // S-74 · el teléfono, solo mientras dura el trato (0608)
    const soloNombre = (x) => x.name === 'Nora Isabel Quintana' && x.phone === null && x.note === null && !/0199|lunes/.test(JSON.stringify(x));

    console.log('0 · Aplicar mientras el equipo frena el negocio (S-46)');
    const freno = new Client({ connectionString: ENT.DBURL }), otroB = (await cli.query(`select j.id::text as id, j.business_id as b from job_postings j where vacante_en_vivo(j) and j.business_id <> $1 order by j.id limit 1`, [B])).rows[0], quien = await persona(); await freno.connect();
    try {
      await freno.query('begin'); await freno.query(`set local lock_timeout = '5s'`); await freno.query('update businesses set updated_at = updated_at where id = $1', [otroB.b]);
      const pid = (await freno.query('select pg_backend_pid() as p')).rows[0].p, yo = (await cli.query('select pg_backend_pid() as p')).rows[0].p;
      const va = J.aplicar(quien, otroB.b, { job: otroB.id, name: 'Nora Isabel Quintana', phone: '5705550199', exp: 1, days: [1], langs: ['es'], reqs: true });
      let espera = false; for (let k = 0; k < 40 && !espera; k++) { espera = (await freno.query('select $1::int = any(pg_blocking_pids($2::int)) as e', [pid, yo])).rows[0].e; if (!espera) await new Promise((r) => setTimeout(r, 50)); }
      await freno.query('rollback'); const r = await va;
      ok(espera && r.ok === true, `quien aplica espera a que termine${r.ok ? '' : ` (${r.msg.es})`}`);
    } finally { await freno.end(); }

    console.log('1 · La solicitud');
    const vj = await vacante(), T = {};
    for (const st of ['sent', 'seen', 'contact', 'interview']) { T[st] = await sol(vj, st); ok(entera(await ve(T[st])), `viva (${st}), aplicó hace 120 días: entera`); }
    ok(corta(await ve(await sol(vj, 'withdrawn', { ret: 0 }))), 'retirada hoy: nombre e inicial');
    ok(sinTel(await ve(await sol(vj, 'not_selected', { resp: 29 }))), 'no seleccionada hace 29 días: nombre y nota, ya sin teléfono');
    const no31 = await sol(vj, 'not_selected', { resp: 31 }); ok(corta(await ve(no31)), 'no seleccionada hace 31 días: nombre e inicial');
    ok(corta(await ve(await sol(vj, 'not_selected'))), 'no seleccionada sin fecha: lo más reservado');
    const pau = await sol(await vacante('paused', 90), 'seen'); ok(entera(await ve(pau)), 'vacante en pausa: sigue viva');
    const c29 = await sol(await vacante('filled', 29), 'interview'); ok(entera(await ve(c29)), 'contratada, cubierta hace 29 días: entera');
    const c31 = await sol(await vacante('filled', 31), 'interview'); ok(soloNombre(await ve(c31)), 'contratada, cubierta hace 31 días: queda el nombre completo');
    const vd = await vacante('filled', 31), d1 = await sol(vd, 'interview'), d2 = await sol(vd, 'contact'); ok(corta(await ve(d1)) && corta(await ve(d2)), 'cubierta con más personas que puestos: no se sabe quién, nombre e inicial');
    const v2 = await vacante('filled', 31, 2), e1 = await sol(v2, 'interview'), e2 = await sol(v2, 'contact'); ok(soloNombre(await ve(e1)) && soloNombre(await ve(e2)), 'dos puestos y dos personas: los dos nombres se quedan');
    const bor = await sol(vj, 'contact'); await cli.query(`update job_applications set name = 'Cuenta borrada', phone = null, note = null where id = $1`, [bor.id]);
    ok((await ve(bor))?.name === 'Cuenta borrada', 'una cuenta borrada no rompe el panel');
    equipo = true;
    for (const s of [T.sent, T.interview, c29, c31]) ok(corta(await ve(s)), 'la vista del equipo: nombre e inicial');
    ok((await J.solicitudesNuevas(B)).every((x) => x.name !== 'Nora Isabel Quintana'), 'la vista del equipo, en Hoy: nombre e inicial'); equipo = false;
    ok((await J.solicitudesNuevas(B)).some((x) => x.id === T.sent.id && x.name === 'Nora Isabel Quintana' && !('phone' in x) && !('note' in x)), 'en Hoy, la nueva con su nombre');
    for (const s of [T.sent, no31, c31]) { const m = await J.miSolicitud(await q1('select number from job_applications where id = $1', [s.id]), s.u); ok(entera(m), 'la persona ve siempre lo suyo'); }

    console.log('2 · Lo vencido no se reabre');
    const est = (s) => q1('select status from job_applications where id = $1', [s.id]);
    ok((await J.responderSolicitud(B, no31.id, 'contact')).ok === false && (await est(no31)) === 'not_selected' && corta(await ve(no31)), 'contestar una vencida: no se puede');
    const no29 = await sol(vj, 'not_selected', { resp: 29 }); await J.responderSolicitud(B, no29.id, 'not_selected');
    ok((await q1(`select answered_at < now() - interval '28 days' from job_applications where id = $1`, [no29.id])) === true, 'repetir «No seleccionado» no mueve la fecha');
    ok((await J.responderSolicitud(B, no29.id, 'contact')).ok === true && entera(await ve(no29)), 'dentro del plazo sí se cambia de opinión');
    const ed = await J.guardarVacante(B, { id: c31.job, t0: 'Cajera de prueba', kind: 'ft', lo: 13, tips: false, days: [1], start: 540, end: 1020, openings: 1, les: 'need', len: 'no', req: [], ben: [], pub: true }, c31.u);
    ok(ed.ok === true && soloNombre(await ve(c31)), 'editar una vacante cubierta no devuelve el teléfono');
    await cli.query('savepoint quitar');
    ok((await J.pasoVacante(B, c31.job, 'quitar')).ok === true && (await q1(`select updated_at < now() - interval '30 days' from job_postings where id = $1`, [c31.job])) === true, 'quitar una vacante cubierta hace tiempo no mueve su fecha');
    await cli.query('rollback to savepoint quitar');
    ok((await J.pasoVacante(B, c31.job, 'publicar')).ok === true && soloNombre(await ve(c31)), 'volver a publicarla tampoco');
    ok(entera(await ve(await sol(c31.job, 'sent', { hace: 0 }))), 'quien aplica a la nueva ronda: entera');
    ok((await J.pasoVacante(B, c29.job, 'publicar')).ok === true && entera(await ve(c29)), 'republicada dentro del plazo: siguen vivas');

    console.log('2b · La cierra el equipo (S-46)');
    const vs = await vacante(), otra = await sol(await vacante(), 'interview'), C = {}, cxt = cx();
    for (const st of ['sent', 'seen', 'contact', 'interview']) C[st] = await sol(vs, st);
    const ret = await sol(vs, 'withdrawn', { ret: 3 }), nos = await sol(vs, 'not_selected', { resp: 2 });
    const ids = await J.cortarSolicitudes(cxt, B, vs), abiertas = Object.values(C).map((x) => x.id);
    ok(JSON.stringify([...ids].sort()) === JSON.stringify([...abiertas].sort()), 'devuelve las cuatro abiertas, para avisarles');
    for (const st in C) { const x = await ve(C[st]); ok(corta(x) && x.st === 'cut' && x.vencida, `${st}: cerrada, nombre e inicial`); }
    ok(corta(await ve(nos)) && (await est(nos)) === 'not_selected', 'no seleccionada hace 2 días: se queda así y el negocio deja de ver sus datos');
    ok((await ve(ret)).st === 'withdrawn' && (await q1('select cut_at is null from job_applications where id = $1', [ret.id])) === true, 'la que retiró la persona no se toca');
    ok(entera(await ve(otra)) && (await est(otra)) === 'interview', 'la de otra vacante sigue igual');
    ok((await J.responderSolicitud(B, C.interview.id, 'contact')).ok === false && (await est(C.interview)) === 'withdrawn', 'el negocio no la puede contestar');
    ok((await J.cortarSolicitudes(cxt, B, vs)).length === 0, 'repetirla no avisa otra vez');
    const numC = await q1('select number from job_applications where id = $1', [C.interview.id]), mC = await J.miSolicitud(numC, C.interview.u);
    ok(mC.status === 'cut' && entera(mC), 'la persona lee que se cerró y sigue viendo lo suyo');
    ok((await J.confirmarEntrevista(C.interview.u, numC)).ok === false, 'la entrevista ya no se confirma');
    avisosP.length = 0; await J.avisarSolicitud(C.interview.id, 'cut');
    ok(avisosP.length === 1 && avisosP[0][1] === 'job_reply' && /no es culpa tuya/.test(JSON.stringify(avisosP)) && !/estafa|fraude|seguridad|denuncia|scam|fraud|safety/i.test(JSON.stringify(avisosP)), 'el aviso no acusa a nadie');
    ok(await q1(`insert into job_applications (number, job_id, business_id, city_id, user_id, name, phone, experience, days, languages) values ('J-' || nextval('job_app_number_seq'), $1::bigint, $2, 'hzl', $3, 'Nora Isabel Quintana', '+15705550199', 1, '{1}', '{es}') returning true`, [vs, B, C.sent.u]) === true, 'si la vacante vuelve, la persona puede aplicar otra vez');
    await cli.query('savepoint vuelve'); await cli.query(`delete from job_applications where job_id = $1::bigint and user_id = $2 and cut_at is null`, [vs, C.sent.u]);
    ok((await J.vacanteDetalle(B, vs, C.sent.u))?.app === null && (await J.vacantesFicha(B, C.sent.u)).find((x) => x.id === vs)?.mi == null, 'y su página no le dice que se retiró');
    await cli.query('rollback to savepoint vuelve');
    const fil = await sol(await vacante('filled', 5), 'interview'); ok((await J.cortarSolicitudes(cxt, B)).includes(otra.id) && corta(await ve(fil)), 'el negocio entero: se cierran todas, también la de quien contrató');

    console.log('3 · El carro a cambio');
    const D = await q1(`select id from businesses where category_id = 'NEG-DEALER' and status = 'active' order by id limit 1`), P = await q1(`select value::text from (select ${app('apps/web/lib/config.ts').cfgSql('vis_purga_dias')} as value) z`), dias = Number(P);
    const TR = { year: 2014, make: 'Toyota', model: 'Corolla', miles: 98000 };
    const vis = async (st, fin, { nota = true, fecha = true } = {}) => { const u = await persona(), f = fin ?? 0;
      const det = { rubro: 'autos', what: 'prueba', item: { es: 'Honda Civic', en: 'Honda Civic' }, item_id: '0', dia: '2026-12-01', min: 600, trade_in: TR };
      const id = await q1(`insert into operations (number, kind, city_id, business_id, user_id, status, scheduled_at, details, customer_note, subtotal_cents, total_cents, deposit_cents, pay_mode, client_key, is_test, sent_at, respond_by, done_at, cancelled_at, answered_at, updated_at)
        values ('D-' || nextval('visit_seq'), 'visit', 'hzl', $1, $2, $3::text, now() + interval '2 days', $4::jsonb, $5, 0, 0, 0, 'local', gen_random_uuid(), true, now() - interval '100 days', case when $3::text = 'pending' then now() + interval '1 day' end,
          case when $3::text = 'done' and $7 then now() - make_interval(days => $6) end, case when $3::text = 'cancelled' then now() - make_interval(days => $6) end, case when $3::text = 'declined' then now() - make_interval(days => $6) end, now() - make_interval(days => $6)) returning id::text`, [D, u, st, JSON.stringify(det), nota ? 'Voy con mi hermano' : null, f, fecha]);
      if (st === 'expired') await cli.query(`insert into operation_events (operation_id, kind, actor, at) values ($1::bigint, 'vis_exp', 'system', now() - make_interval(days => $2))`, [id, f]);
      return { u, id, num: await q1('select number from operations where id = $1', [id]) }; };
    const actor = await persona(), lista = async (x) => { const p = await V.visPanel(D); return [...p.esperan, ...p.hoy, ...p.proximas, ...p.pasadas].find((y) => y.numero === x.num); };
    const ambos = async (x) => { const l = await lista(x), d = await V.visDetalle(D, x.num, actor); if (!l || !d) throw new Error(`la visita ${x.num} no sale en el panel`); return [l.trade, d.trade]; };
    const si = (t) => t.every((x) => x?.model === 'Corolla'), nada = (t) => t.every((x) => x === null);
    const viva = await vis('pending'), conf = await vis('confirmed'); ok(si(await ambos(viva)) && si(await ambos(conf)), 'con la visita viva: sale en la lista y en el detalle');
    for (const st of ['done', 'cancelled', 'declined', 'expired']) {
      ok(si(await ambos(await vis(st, dias - 1))), `${st} hace ${dias - 1} días: sale`);
      const x = await vis(st, dias + 1); ok(nada(await ambos(x)) && nada(await ambos(x)), `${st} hace ${dias + 1} días: ya no, ni después de borrarse la nota`);
      ok((await V.visVista(x.u, x.num)).trade?.model === 'Corolla', `${st}: la persona ve lo suyo`);
    }
    ok(nada(await ambos(await vis('done', 1, { fecha: false }))), 'cerrada sin fecha: lo más reservado');
    equipo = true; ok(nada(await ambos(viva)) && nada(await ambos(conf)), 'la vista del equipo no lo recibe');
    const conNota = (x) => /Voy con mi hermano/.test(JSON.stringify(x)), todo = async (x) => [await lista(x), await V.visDetalle(D, x.num, actor)];
    ok(!conNota(await todo(viva)) && !conNota(await todo(conf)), 'la vista del equipo no recibe la nota de la visita'); equipo = false;
    ok((await V.visDetalle(D, viva.num, actor)).nota === 'Voy con mi hermano' && (await V.visVista(viva.u, viva.num)).nota === 'Voy con mi hermano', 'el negocio y la persona sí la ven');
    avisos.length = 0; await V.avisarVisitaNueva(viva.num); ok(avisos.length === 1 && avisos[0][1] === 'biz_vis' && !/Corolla|Toyota/.test(JSON.stringify(avisos)), 'el aviso al negocio sale sin el carro');
  } finally { await cli.query('rollback'); await cli.end(); }
  console.log(malos ? `✗ ${malos} comprobaciones mal` : 'OK solicitante-reservado'); process.exit(malos ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
